import {
  Injectable,
  Logger,
  NotFoundException,
  type OnModuleDestroy,
  Optional,
} from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import type {
  IPresenceHeartbeatRequest,
  IPresenceNowPlaying,
  IPresenceResponse,
  IPresenceSource,
  IPresenceUserStats,
} from "@mooncellar/schemas";
import mongoose, { type Model } from "mongoose";
import { Game } from "../games/schemas/game.schema";
import { Playthrough } from "../games/schemas/playthroughs.schema";
import { SteamLibrary } from "../steam/schemas/steam-library.schema";
import { User } from "../user/schemas/user.schema";
import {
  type IPresencePullProvider,
  type IPresenceUserContext,
  type IRawPullPresence,
  PRESENCE_SOURCE_PRIORITY,
  type PresenceBroadcaster,
} from "./presence.types";
import { SteamPresenceProvider } from "./providers/steam-presence.provider";

export const PRESENCE_TTL_MS = 120_000;
export const PRESENCE_PULL_CACHE_MS = 45_000;
const PRESENCE_SWEEP_INTERVAL_MS = 45_000;
const STEAM_GAME_CACHE_TTL_MS = 10 * 60_000;

interface PresenceSlot {
  entry: IPresenceNowPlaying;
  expiresAt: number;
}

interface LeanGameMeta {
  _id: mongoose.Types.ObjectId;
  slug: string;
  name: string;
  cover?: string | null;
  bannerImage?: string | null;
  backgroundImage?: string | null;
  artworks?: string[];
  screenshots?: string[];
  first_release?: number;
  genres?: string[];
  steamAchievements?: {
    appId: number;
    total: number;
  };
}

interface LeanUserPresenceDoc {
  _id: mongoose.Types.ObjectId;
  settings?: {
    showNowPlaying?: boolean;
  };
  steam?: {
    steamId?: string;
    achievements?: Array<{
      appId: number;
      gameId: string | null;
      unlocked: number;
      total: number;
    }>;
  };
}

interface LeanPlaythroughDoc {
  category?: IPresenceUserStats["status"];
  isMastered?: boolean;
  time?: number;
}

interface LeanSteamLibraryDoc {
  games?: Array<{
    appId: number;
    gameId?: mongoose.Types.ObjectId;
    playtime?: number;
  }>;
}

const GAME_META_SELECT =
  "_id slug name cover bannerImage backgroundImage artworks screenshots first_release genres steamAchievements";

function pickGameBanner(
  game: LeanGameMeta | null,
  fallback?: string | null
): string | null {
  return (
    game?.bannerImage ||
    game?.backgroundImage ||
    game?.artworks?.[0] ||
    game?.screenshots?.[0] ||
    fallback ||
    null
  );
}

function extractReleaseYear(firstRelease?: number): number | null {
  if (!firstRelease || !Number.isFinite(firstRelease)) return null;
  const ms = firstRelease > 1e11 ? firstRelease : firstRelease * 1000;
  const year = new Date(ms).getUTCFullYear();
  return year >= 1970 && year <= 2100 ? year : null;
}

function presenceFingerprint(entry: IPresenceNowPlaying | null): string {
  if (!entry) return "null";
  return JSON.stringify([
    entry.source,
    entry.gameId ?? null,
    entry.gameSlug ?? null,
    entry.gameName,
    entry.externalId ?? null,
    entry.details ?? null,
    entry.userStats ?? null,
  ]);
}

@Injectable()
export class PresenceService implements OnModuleDestroy {
  private readonly logger = new Logger(PresenceService.name);
  private readonly slots = new Map<string, Map<IPresenceSource, PresenceSlot>>();
  private readonly pullCheckedAt = new Map<string, number>();
  private readonly hiddenUsers = new Set<string>();
  private readonly watchers = new Map<string, number>();
  private readonly inFlightPolls = new Map<
    string,
    Promise<IPresenceNowPlaying | null>
  >();
  private readonly steamGameCache = new Map<
    string,
    { game: LeanGameMeta | null; expiresAt: number }
  >();
  private readonly providers: IPresencePullProvider[];
  private broadcaster?: PresenceBroadcaster;
  private sweepTimer?: ReturnType<typeof setInterval>;

  constructor(
    @InjectModel(Game.name) private readonly gameModel: Model<Game>,
    @Optional()
    @InjectModel(User.name)
    private readonly userModel?: Model<User>,
    @Optional()
    @InjectModel(Playthrough.name)
    private readonly playthroughModel?: Model<Playthrough>,
    @Optional()
    @InjectModel(SteamLibrary.name)
    private readonly steamLibraryModel?: Model<SteamLibrary>,
    @Optional() steamProvider?: SteamPresenceProvider
  ) {
    this.providers = steamProvider ? [steamProvider] : [];

    if (process.env.NODE_ENV !== "test") {
      this.sweepTimer = setInterval(() => {
        void this.runPeriodicMaintenance();
      }, PRESENCE_SWEEP_INTERVAL_MS);
      this.sweepTimer.unref?.();
    }
  }

  onModuleDestroy(): void {
    if (this.sweepTimer) {
      clearInterval(this.sweepTimer);
      this.sweepTimer = undefined;
    }
  }

  setBroadcaster(broadcaster: PresenceBroadcaster): void {
    this.broadcaster = broadcaster;
  }

  addWatcher(userId: string): void {
    this.watchers.set(userId, (this.watchers.get(userId) ?? 0) + 1);
  }

  removeWatcher(userId: string): void {
    const next = (this.watchers.get(userId) ?? 1) - 1;
    if (next <= 0) {
      this.watchers.delete(userId);
    } else {
      this.watchers.set(userId, next);
    }
  }

  handleVisibilityChanged(userId: string, showNowPlaying: boolean): void {
    const prev = this.get(userId);
    if (!showNowPlaying) {
      this.hiddenUsers.add(userId);
      this.deleteSlot(userId, "steam");
      this.pullCheckedAt.delete(userId);
    } else {
      this.hiddenUsers.delete(userId);
      this.pullCheckedAt.delete(userId);
    }
    const next = this.get(userId);
    if (presenceFingerprint(prev) !== presenceFingerprint(next)) {
      this.broadcaster?.(userId, next);
    }
  }

  async heartbeat(
    userId: string,
    dto: IPresenceHeartbeatRequest,
    now = Date.now()
  ): Promise<IPresenceResponse> {
    const game = await this.resolveGame(dto);
    if (!game) {
      throw new NotFoundException(
        `Game not found: ${dto.slug ?? dto.gameId ?? ""}`
      );
    }

    const prevVisible = this.get(userId, now);
    const gameId = String(game._id);
    const nowIso = new Date(now).toISOString();
    const existing = this.getSlot(userId, "mooncellar_hub", now);
    const startedAt =
      existing && existing.gameId === gameId ? existing.startedAt : nowIso;

    const userCtx = await this.loadUserContext(userId);
    if (userCtx && !userCtx.showNowPlaying) {
      this.hiddenUsers.add(userId);
    } else if (userCtx) {
      this.hiddenUsers.delete(userId);
    }

    const userStats = await this.buildUserStats(userId, game, undefined, userCtx);
    const releaseYear = extractReleaseYear(game.first_release);

    const entry: IPresenceNowPlaying = {
      source: "mooncellar_hub",
      gameId,
      gameSlug: game.slug,
      gameName: game.name,
      gameCover: game.cover ?? null,
      gameBanner: pickGameBanner(game),
      ...(releaseYear ? { gameReleaseYear: releaseYear } : {}),
      ...(game.genres?.[0] ? { gameGenre: game.genres[0] } : {}),
      ...(dto.details ? { details: dto.details } : {}),
      ...(userStats ? { userStats } : {}),
      startedAt,
      updatedAt: nowIso,
      ...(dto.client ? { client: dto.client } : {}),
    };

    this.setSlot(userId, "mooncellar_hub", {
      entry,
      expiresAt: now + PRESENCE_TTL_MS,
    });

    const nextVisible = this.get(userId, now);
    if (presenceFingerprint(prevVisible) !== presenceFingerprint(nextVisible)) {
      this.broadcaster?.(userId, nextVisible);
    }

    return { nowPlaying: entry };
  }

  clear(
    userId: string,
    source: IPresenceSource = "mooncellar_hub",
    now = Date.now()
  ): void {
    const prev = this.get(userId, now);
    this.deleteSlot(userId, source);
    const next = this.get(userId, now);
    if (presenceFingerprint(prev) !== presenceFingerprint(next)) {
      this.broadcaster?.(userId, next);
    }
  }

  get(userId: string, now = Date.now()): IPresenceNowPlaying | null {
    if (this.hiddenUsers.has(userId)) return null;

    const userSlots = this.slots.get(userId);
    if (!userSlots || !userSlots.size) return null;

    let best: IPresenceNowPlaying | null = null;
    let bestPriority = -1;

    for (const [source, slot] of userSlots) {
      if (slot.expiresAt <= now) {
        userSlots.delete(source);
        continue;
      }
      const priority = PRESENCE_SOURCE_PRIORITY[source] ?? 0;
      if (priority > bestPriority) {
        bestPriority = priority;
        best = slot.entry;
      }
    }

    if (!userSlots.size) {
      this.slots.delete(userId);
    }

    return best;
  }

  async resolveForUser(
    userId: string,
    now = Date.now()
  ): Promise<IPresenceNowPlaying | null> {
    const activeHub = this.getSlot(userId, "mooncellar_hub", now);
    if (activeHub) {
      return this.hiddenUsers.has(userId) ? null : activeHub;
    }

    const hasEnabledPull = this.providers.some((p) => p.isEnabled());
    if (
      !hasEnabledPull ||
      !this.userModel ||
      !mongoose.Types.ObjectId.isValid(userId)
    ) {
      return this.get(userId, now);
    }

    const lastChecked = this.pullCheckedAt.get(userId) ?? 0;
    if (now - lastChecked < PRESENCE_PULL_CACHE_MS) {
      return this.get(userId, now);
    }

    const existingFlight = this.inFlightPolls.get(userId);
    if (existingFlight) {
      return existingFlight;
    }

    const promise = this.pollUsers([userId], now)
      .then(() => this.get(userId, now))
      .finally(() => {
        this.inFlightPolls.delete(userId);
      });

    this.inFlightPolls.set(userId, promise);
    return promise;
  }

  async pollUsers(userIds: string[], now = Date.now()): Promise<void> {
    if (!userIds.length || !this.userModel) return;

    const validIds = userIds.filter((id) => mongoose.Types.ObjectId.isValid(id));
    if (!validIds.length) return;

    const enabledProviders = this.providers.filter((p) => p.isEnabled());
    if (!enabledProviders.length) return;

    const contexts = await this.loadUserContexts(validIds);
    const contextById = new Map<string, IPresenceUserContext>();

    for (const ctx of contexts) {
      contextById.set(ctx.userId, ctx);
      this.pullCheckedAt.set(ctx.userId, now);
      if (!ctx.showNowPlaying) {
        this.hiddenUsers.add(ctx.userId);
        this.deleteSlot(ctx.userId, "steam");
      } else {
        this.hiddenUsers.delete(ctx.userId);
      }
    }

    for (const userId of validIds) {
      if (!contextById.has(userId)) {
        this.pullCheckedAt.set(userId, now);
      }
    }

    for (const provider of enabledProviders) {
      const eligible = contexts.filter((ctx) => provider.canPoll(ctx));
      if (!eligible.length) continue;

      const batchResults = await provider.fetchBatch(eligible);
      for (const [userId, raw] of batchResults) {
        const prevVisible = this.get(userId, now);
        if (!raw) {
          this.deleteSlot(userId, provider.source);
        } else {
          const ctx = contextById.get(userId);
          const entry = await this.buildPullEntry(userId, raw, now, ctx);
          this.setSlot(userId, provider.source, {
            entry,
            expiresAt: now + PRESENCE_PULL_CACHE_MS * 2,
          });
        }
        const nextVisible = this.get(userId, now);
        if (presenceFingerprint(prevVisible) !== presenceFingerprint(nextVisible)) {
          this.broadcaster?.(userId, nextVisible);
        }
      }
    }
  }

  private async runPeriodicMaintenance(): Promise<void> {
    const now = Date.now();
    for (const userId of Array.from(this.slots.keys())) {
      const prev = this.peek(userId);
      const next = this.get(userId, now);
      if (presenceFingerprint(prev) !== presenceFingerprint(next)) {
        this.broadcaster?.(userId, next);
      }
    }

    for (const [userId, ts] of this.pullCheckedAt) {
      if (now - ts >= PRESENCE_PULL_CACHE_MS) {
        this.pullCheckedAt.delete(userId);
      }
    }

    for (const [appId, entry] of this.steamGameCache) {
      if (entry.expiresAt <= now) {
        this.steamGameCache.delete(appId);
      }
    }

    const watched = Array.from(this.watchers.keys());
    if (watched.length) {
      try {
        await this.pollUsers(watched, now);
      } catch (error) {
        this.logger.warn(
          `Periodic presence poll failed: ${error instanceof Error ? error.message : String(error)}`
        );
      }
    }
  }

  private peek(userId: string): IPresenceNowPlaying | null {
    if (this.hiddenUsers.has(userId)) return null;

    const userSlots = this.slots.get(userId);
    if (!userSlots || !userSlots.size) return null;

    let best: IPresenceNowPlaying | null = null;
    let bestPriority = -1;
    for (const [source, slot] of userSlots) {
      const priority = PRESENCE_SOURCE_PRIORITY[source] ?? 0;
      if (priority > bestPriority) {
        bestPriority = priority;
        best = slot.entry;
      }
    }
    return best;
  }

  private getSlot(
    userId: string,
    source: IPresenceSource,
    now: number
  ): IPresenceNowPlaying | null {
    const userSlots = this.slots.get(userId);
    const slot = userSlots?.get(source);
    if (!slot) return null;
    if (slot.expiresAt <= now) {
      userSlots?.delete(source);
      if (userSlots && !userSlots.size) {
        this.slots.delete(userId);
      }
      return null;
    }
    return slot.entry;
  }

  private setSlot(
    userId: string,
    source: IPresenceSource,
    slot: PresenceSlot
  ): void {
    let userSlots = this.slots.get(userId);
    if (!userSlots) {
      userSlots = new Map<IPresenceSource, PresenceSlot>();
      this.slots.set(userId, userSlots);
    }
    userSlots.set(source, slot);
  }

  private deleteSlot(userId: string, source: IPresenceSource): void {
    const userSlots = this.slots.get(userId);
    if (!userSlots) return;
    userSlots.delete(source);
    if (!userSlots.size) {
      this.slots.delete(userId);
    }
  }

  private async buildPullEntry(
    userId: string,
    raw: IRawPullPresence,
    now: number,
    userCtx?: IPresenceUserContext
  ): Promise<IPresenceNowPlaying> {
    const nowIso = new Date(now).toISOString();
    const existing = this.getSlot(userId, raw.source, now);
    const isSameGame =
      existing &&
      ((raw.externalId && existing.externalId === raw.externalId) ||
        existing.gameName === raw.gameName);
    const startedAt = isSameGame ? existing.startedAt : nowIso;

    const game =
      raw.source === "steam"
        ? await this.findGameBySteamAppId(raw.externalId, now)
        : null;

    const appIdNum = Number(raw.externalId);
    const userStats = await this.buildUserStats(
      userId,
      game,
      Number.isFinite(appIdNum) ? appIdNum : undefined,
      userCtx
    );
    const releaseYear = extractReleaseYear(game?.first_release);

    return {
      source: raw.source,
      gameId: game ? String(game._id) : null,
      gameSlug: game?.slug ?? null,
      gameName: game?.name ?? raw.gameName,
      gameCover: game?.cover ?? raw.fallbackCover ?? null,
      gameBanner: pickGameBanner(game, raw.fallbackBanner),
      ...(releaseYear ? { gameReleaseYear: releaseYear } : {}),
      ...(game?.genres?.[0] ? { gameGenre: game.genres[0] } : {}),
      externalId: raw.externalId,
      ...(raw.externalUrl ? { externalUrl: raw.externalUrl } : {}),
      ...(raw.details ? { details: raw.details } : {}),
      ...(userStats ? { userStats } : {}),
      startedAt,
      updatedAt: nowIso,
    };
  }

  private async findGameBySteamAppId(
    appId: string,
    now: number
  ): Promise<LeanGameMeta | null> {
    const cached = this.steamGameCache.get(appId);
    if (cached && cached.expiresAt > now) {
      return cached.game;
    }

    const game = await this.gameModel
      .findOne({
        externalPages: { $elemMatch: { name: "Steam", uid: appId } },
      })
      .select(GAME_META_SELECT)
      .lean<LeanGameMeta>()
      .exec();

    this.steamGameCache.set(appId, {
      game: game ?? null,
      expiresAt: now + STEAM_GAME_CACHE_TTL_MS,
    });

    return game ?? null;
  }

  private async loadUserContext(
    userId: string
  ): Promise<IPresenceUserContext | undefined> {
    if (!this.userModel || !mongoose.Types.ObjectId.isValid(userId)) {
      return undefined;
    }
    const [ctx] = await this.loadUserContexts([userId]);
    return ctx;
  }

  private async loadUserContexts(
    userIds: string[]
  ): Promise<IPresenceUserContext[]> {
    if (!this.userModel) return [];
    const validIds = userIds.filter((id) => mongoose.Types.ObjectId.isValid(id));
    if (!validIds.length) return [];

    const docs = await this.userModel
      .find({ _id: { $in: validIds } })
      .select("_id settings.showNowPlaying steam.steamId steam.achievements")
      .lean<LeanUserPresenceDoc[]>()
      .exec();

    return docs.map((doc) => ({
      userId: String(doc._id),
      showNowPlaying: doc.settings?.showNowPlaying !== false,
      steamId: doc.steam?.steamId ?? null,
      steamAchievements: doc.steam?.achievements?.map((item) => ({
        appId: item.appId,
        gameId: item.gameId,
        unlocked: item.unlocked,
        total: item.total,
        masteredAt: null,
      })),
    }));
  }

  private async buildUserStats(
    userId: string,
    game: LeanGameMeta | null,
    steamAppId?: number,
    userCtx?: IPresenceUserContext
  ): Promise<IPresenceUserStats | undefined> {
    const stats: IPresenceUserStats = {};
    const gameId = game ? String(game._id) : null;

    if (
      gameId &&
      this.playthroughModel &&
      mongoose.Types.ObjectId.isValid(userId) &&
      mongoose.Types.ObjectId.isValid(gameId)
    ) {
      const playthrough = await this.playthroughModel
        .findOne({ userId, gameId })
        .sort({ updatedAt: -1 })
        .select("category isMastered time")
        .lean<LeanPlaythroughDoc>()
        .exec();

      if (playthrough?.category) {
        stats.status = playthrough.category;
      }
      if (playthrough?.isMastered) {
        stats.isMastered = true;
      }
      if (typeof playthrough?.time === "number" && playthrough.time > 0) {
        stats.playtimeHours = Math.round(playthrough.time * 10) / 10;
      }
    }

    const resolvedAppId = steamAppId ?? game?.steamAchievements?.appId;
    if (
      resolvedAppId &&
      this.steamLibraryModel &&
      mongoose.Types.ObjectId.isValid(userId)
    ) {
      const library = await this.steamLibraryModel
        .findOne(
          { userId, "games.appId": resolvedAppId },
          { games: { $elemMatch: { appId: resolvedAppId } } }
        )
        .lean<LeanSteamLibraryDoc>()
        .exec();
      const minutes = library?.games?.[0]?.playtime;
      if (typeof minutes === "number" && minutes > 0) {
        stats.playtimeHours = Math.round((minutes / 60) * 10) / 10;
      }
    }

    const achievementEntry = userCtx?.steamAchievements?.find(
      (item) =>
        (resolvedAppId && item.appId === resolvedAppId) ||
        (gameId && item.gameId === gameId)
    );
    if (achievementEntry && achievementEntry.total > 0) {
      stats.achievementsUnlocked = achievementEntry.unlocked;
      stats.achievementsTotal = achievementEntry.total;
    }

    return Object.keys(stats).length ? stats : undefined;
  }

  private async resolveGame(
    dto: IPresenceHeartbeatRequest
  ): Promise<LeanGameMeta | null> {
    if (dto.gameId && mongoose.Types.ObjectId.isValid(dto.gameId)) {
      return this.gameModel
        .findById(dto.gameId)
        .select(GAME_META_SELECT)
        .lean<LeanGameMeta>()
        .exec();
    }

    if (dto.slug) {
      return this.gameModel
        .findOne({ slug: dto.slug })
        .select(GAME_META_SELECT)
        .lean<LeanGameMeta>()
        .exec();
    }

    return null;
  }
}
