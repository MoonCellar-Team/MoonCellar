import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  type OnModuleInit,
} from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import mongoose, { Model, Types } from "mongoose";
import type { IConflictSubject } from "@mooncellar/schemas";
import { ConflictsService } from "../conflicts/services/conflicts.service";
import type { IConflictDecision } from "../conflicts/types/conflicts.types";
import { GameMatcherService } from "../games/matching/game-matcher.service";
import { resolveMatch } from "../games/matching/game-matcher.utils";
import { IGDB_MATCH_PROFILE } from "../games/matching/match-profiles";
import {
  buildIgdbQueryParams,
  getLink,
  getMaxUpdatedAt,
  igdbAgent,
  igdbAuth,
  igdbParser,
  parseStoreNameFromUrl,
  runWithConcurrency,
} from "./utils/igdb";
import { type ParserType } from "./interface/common.interface";
import { getImageLink, isSameObjectIdList } from "../../shared/utils";
import { normalizeTitle } from "../games/utils/title-match.utils";
import { withGameDerivedFields } from "../../shared/game-derived";
import {
  gameIsAdult,
  getAdultGameIds,
  getCharacterDerivedFields,
  refreshCharactersForAdultChange,
} from "../../shared/character-derived";
import { findSteamAppInfo, mergeSteamStore } from "../steam/utils/steam.utils";
import { Game, type GameDocument } from "../games/schemas/game.schema";
import {
  Platform,
  type PlatformDocument,
} from "../games/schemas/platform.schema";
import {
  Character,
  type CharacterDocument,
} from "../games/schemas/character.schema";
import { FileService } from "../user/services/file-upload.service";
import { HttpService } from "@nestjs/axios";
import {
  SyncState,
  type SyncStateDocument,
} from "../games/schemas/sync-state.schema";
import { Cron } from "@nestjs/schedule";
import { PinoLogger } from "nestjs-pino";
import { runInCronLogContext } from "../../shared/cron-logging";
import { runCronExclusive, withDbLock } from "../../shared/cron-mutex";
import { BusinessMetricsService } from "../metrics/business-metrics.service";
import {
  IGDB_CHARACTERS_LINK_GAMES_CRON,
  IGDB_CHARACTERS_LINK_GAMES_CRON_OPTIONS,
  IGDB_CHARACTERS_SYNC_CRON,
  IGDB_CHARACTERS_SYNC_CRON_OPTIONS,
  IGDB_CHARACTERS_SYNC_TO_CHARACTERS_CONCURRENCY,
  IGDB_CHARACTERS_SYNC_UPDATED_DELAY_MS,
  IGDB_CHARACTERS_SYNC_UPDATED_LIMIT,
  IGDB_GAMES_LINK_RELATED_CRON,
  IGDB_GAMES_LINK_RELATED_CRON_OPTIONS,
  IGDB_GAMES_SYNC_CRON,
  IGDB_GAMES_SYNC_CRON_OPTIONS,
  IGDB_GAMES_SYNC_TO_GAMES_CONCURRENCY,
  IGDB_GAMES_SYNC_UPDATED_DELAY_MS,
  IGDB_GAMES_SYNC_UPDATED_LIMIT,
} from "./constants/sync";
import {
  categoryTypeNames,
  externalGameSourceNames,
  gameStatusNames,
} from "./constants/common";
import {
  CHARACTER_GAMES_LINK_BATCH_SIZE,
  CHARACTER_MUG_SHOT_FIELD,
  CHARACTER_QUERY_FIELDS,
  DEFAULT_GAMES_SYNC_CONCURRENCY,
  DEFAULT_IGDB_SYNC_DELAY_MS,
  DEFAULT_IGDB_SYNC_LIMIT,
  IMAGE_FIELDS,
  PLATFORM_QUERY_FIELDS,
  RELATED_GAMES_LINK_BATCH_SIZE,
  SINGLE_GAME_QUERY_FIELDS,
  UPDATABLE_CHARACTER_FIELDS,
  UPDATABLE_GAME_FIELDS,
  UPDATABLE_PLATFORM_FIELDS,
} from "./constants/igdb";
import { S3_FOLDERS, type S3Folder } from "../../shared/s3";
import {
  IGDB_CONFLICT_CANDIDATES_LIMIT,
  isConfirmedIgdbMatch,
  toIgdbMatchSubject,
  withoutOtherIgdbGames,
} from "./utils/igdb-match.utils";
import { buildEditionLinks } from "./utils/edition-links.utils";

type ImageField = (typeof IMAGE_FIELDS)[number];

const HYPES_FIELD = "hypes" as const;

const ALL_UPDATABLE_GAME_FIELDS = [
  ...UPDATABLE_GAME_FIELDS,
  ...IMAGE_FIELDS,
  HYPES_FIELD,
] as const;

const RELATED_GAME_ARRAY_FIELDS = [
  "dlcs",
  "expansions",
  "standalone_expansions",
  "bundles",
  "expanded_games",
  "forks",
  "ports",
  "remakes",
  "remasters",
  "similar_games",
] as const;

const mergeFranchises = (
  franchises?: { id: number; name: string }[],
  franchise?: { id: number; name: string },
  collections?: { id: number; name: string }[]
) => {
  const merged = [...(franchises || [])];
  if (franchise && !merged.some((f) => f.id === franchise.id)) {
    merged.push(franchise);
  }
  for (const collection of collections || []) {
    if (!merged.some((f) => f.name === collection.name)) {
      merged.push(collection);
    }
  }
  return merged;
};

const isFieldValueEmpty = (value: unknown) => {
  if (value === undefined || value === null) return true;
  if (Array.isArray(value)) return value.length === 0;
  if (typeof value === "string") return value.length === 0;
  return false;
};

type UpdatablePlatformField = (typeof UPDATABLE_PLATFORM_FIELDS)[number];

const ALL_UPDATABLE_CHARACTER_FIELDS = [
  ...UPDATABLE_CHARACTER_FIELDS,
  CHARACTER_MUG_SHOT_FIELD,
] as const;

type UpdatableCharacterField = (typeof ALL_UPDATABLE_CHARACTER_FIELDS)[number];

const isEmptyValue = (value: unknown) =>
  value == null || value === "" || (Array.isArray(value) && !value.length);

type TUpsertOptions = {
  parseImages?: boolean;
  field?: string;
  forceParse?: boolean;
  matchNew?: boolean;
};

type TIgdbSyncOptions = {
  limit?: number;
  delayMs?: number;
  concurrency?: number;
  parseImages?: boolean;
  field?: string;
  forceParse?: boolean;
};

@Injectable()
export class IGDBService implements OnModuleInit {
  private readonly logger = new Logger(IGDBService.name);
  private isSyncUpdatedGamesCronRunning = false;
  private isSyncUpdatedCharactersCronRunning = false;
  constructor(
    @InjectModel(SyncState.name)
    private SyncStateModel: Model<SyncStateDocument>,
    @InjectModel(Game.name)
    private Games: Model<GameDocument>,
    @InjectModel(Platform.name)
    private Platforms: Model<PlatformDocument>,
    @InjectModel(Character.name)
    private Characters: Model<CharacterDocument>,
    private fileService: FileService,
    private httpService: HttpService,
    private readonly pino: PinoLogger,
    private readonly metrics: BusinessMetricsService,
    private readonly conflicts: ConflictsService,
    private readonly gameMatcher: GameMatcherService
  ) {}

  onModuleInit() {
    this.conflicts.register({
      source: "igdb",
      direction: "games",
      linkField: "igdb.gameId",
      describe: (igdbId) => this.describeConflict(igdbId),
      apply: (decisions) => this.applyConflictDecisions(decisions),
    });
  }

  async getToken() {
    const { data: authData } = await igdbAuth();
    return authData;
  }

  async backfillGamesFromIgdb(options?: {
    limit?: number;
    delayMs?: number;
    concurrency?: number;
    parseImages?: boolean;
    field?: string;
    forceParse?: boolean;
    releaseAfter?: number;
    skipCheckpoint?: boolean;
  }) {
    try {
      const token = await this.getIgdbToken();

      let processedCount = 0;
      let checkpoint = 0;

      if (!options?.skipCheckpoint) {
        await this.markBackfillStarted("games");
      }

      let alreadyFilledCount = 0;
      if (options?.field && !options?.forceParse) {
        const filledFilter: mongoose.FilterQuery<GameDocument> = {
          [options.field]: { $nin: [null, "", []] },
        };
        if (typeof options?.releaseAfter === "number") {
          filledFilter.first_release = { $gt: options.releaseAfter };
        }
        alreadyFilledCount = await this.Games.countDocuments(filledFilter);
      }

      await igdbParser<IGDBExpandedGame>({
        token,
        action: "games",
        options: {
          limit: options?.limit || DEFAULT_IGDB_SYNC_LIMIT,
          delayMs: options?.delayMs ?? DEFAULT_IGDB_SYNC_DELAY_MS,
          sort: "updated_at asc",
          fields: SINGLE_GAME_QUERY_FIELDS,
          where:
            typeof options?.releaseAfter === "number"
              ? `first_release_date > ${options.releaseAfter}`
              : undefined,
          isCollectItems: false,
        },
        parsingCallback: async (items, page) => {
          const existingGames = await this.Games.find({
            "igdb.gameId": { $in: items.map((item) => item.id) },
          })
            .select(
              "_id slug type createdAt igdb cover screenshots artworks isStopParsingPictures isStopParsing isCustom vndb themes" +
                (options?.field ? ` ${options.field}` : "")
            )
            .lean();

          const existingGamesByIgdbId = new Map(
            existingGames.map((game) => [game.igdb.gameId, game])
          );

          const itemsToProcess =
            options?.field && !options?.forceParse
              ? items.filter((igdbGame) => {
                  const existingGame = existingGamesByIgdbId.get(igdbGame.id);
                  return (
                    !existingGame ||
                    isFieldValueEmpty(
                      (existingGame as unknown as Record<string, unknown>)[
                        options.field
                      ]
                    )
                  );
                })
              : items;

          await runWithConcurrency(
            itemsToProcess,
            options?.concurrency || DEFAULT_GAMES_SYNC_CONCURRENCY,
            async (igdbGame) => {
              try {
                await this.upsertGameFromIgdb(
                  igdbGame,
                  existingGamesByIgdbId.get(igdbGame.id),
                  {
                    parseImages: options?.parseImages ?? false,
                    field: options?.field,
                    forceParse: options?.forceParse,
                  }
                );
                processedCount++;
              } catch (e) {
                this.logger.error(
                  e,
                  `Failed to upsert game from IGDB during backfill: ${igdbGame.id}`
                );
              }
            }
          );

          const remainingTotal = Math.max(page.total - alreadyFilledCount, 0);
          this.logger.log(
            `IGDB games backfill progress: page ${page.page}, processed ${processedCount}/${remainingTotal}`
          );

          if (!options?.skipCheckpoint) {
            checkpoint = getMaxUpdatedAt(items, checkpoint);
            await this.setBackfillProgress("games", checkpoint);
          }
        },
      });

      if (!options?.skipCheckpoint) {
        await this.markBackfillCompleted("games", checkpoint);
      }

      this.logger.log(
        `IGDB games backfill finished, processed ${processedCount} games`
      );

      return {
        processedCount,
        lastUpdatedAt: checkpoint,
      };
    } catch (err) {
      this.logger.error(err, `Failed to backfill games from IGDB`);
      throw err;
    }
  }

  async syncGamesFromIgdb(options?: TIgdbSyncOptions) {
    const lock = await withDbLock(this.Games.db, "igdb-games-sync", () =>
      this.runGamesSync(options)
    );

    if (!lock.locked) {
      this.logger.warn(
        "IGDB games sync skipped: it is running in another process"
      );
      return;
    }

    return lock.result;
  }

  private async runGamesSync(options?: TIgdbSyncOptions) {
    try {
      const token = await this.getIgdbToken();

      const state = await this.getBackfillState("games");
      if (!state?.backfillCompleted) {
        throw new BadRequestException(
          "IGDB games backfill must complete before sync can run"
        );
      }

      let checkpoint = await this.getSyncCheckpoint("games");
      let changedCount = 0;

      await igdbParser<IGDBExpandedGame>({
        token,
        action: "games",
        options: {
          limit: options?.limit || DEFAULT_IGDB_SYNC_LIMIT,
          delayMs: options?.delayMs ?? DEFAULT_IGDB_SYNC_DELAY_MS,
          where: `updated_at > ${checkpoint}`,
          sort: "updated_at asc",
          fields: SINGLE_GAME_QUERY_FIELDS,
          isCollectItems: false,
        },
        parsingCallback: async (items) => {
          const existingGames = await this.Games.find({
            "igdb.gameId": { $in: items.map((item) => item.id) },
          })
            .select(
              "_id slug type createdAt igdb cover screenshots artworks isStopParsingPictures isStopParsing isCustom vndb themes"
            )
            .lean();

          const existingGamesByIgdbId = new Map(
            existingGames.map((game) => [game.igdb.gameId, game])
          );

          await runWithConcurrency(
            items,
            options?.concurrency || DEFAULT_GAMES_SYNC_CONCURRENCY,
            async (igdbGame) => {
              try {
                const existingGame = existingGamesByIgdbId.get(igdbGame.id);
                await this.upsertGameFromIgdb(igdbGame, existingGame, {
                  parseImages: options?.parseImages ?? true,
                  field: options?.field,
                  forceParse: options?.forceParse,
                  matchNew: true,
                });
                this.metrics.recordGames(
                  "igdb",
                  existingGame ? "updated" : "added",
                  1
                );
                changedCount++;
              } catch (e) {
                this.logger.error(
                  e,
                  `Failed to upsert game from IGDB: ${igdbGame.id}`
                );
              }
            }
          );

          checkpoint = getMaxUpdatedAt(items, checkpoint);
          await this.setSyncCheckpoint("games", checkpoint);
        },
      });

      return { changedCount, lastUpdatedAt: checkpoint };
    } catch (err) {
      this.logger.error(err, "Failed to sync games from IGDB");
      throw err;
    }
  }

  @Cron(IGDB_GAMES_SYNC_CRON, IGDB_GAMES_SYNC_CRON_OPTIONS)
  async syncUpdatedGamesCron() {
    return runCronExclusive(() =>
      runInCronLogContext(this.pino, "igdb-games-sync", () =>
        this.metrics.trackSync("igdb-games-sync", () =>
          this.runSyncUpdatedGamesCron()
        )
      )
    );
  }

  @Cron(IGDB_GAMES_LINK_RELATED_CRON, IGDB_GAMES_LINK_RELATED_CRON_OPTIONS)
  async linkRelatedGamesCron() {
    return runCronExclusive(() =>
      runInCronLogContext(this.pino, "igdb-games-link-related", () =>
        this.metrics.trackSync("igdb-games-link-related", () =>
          this.linkRelatedGames()
        )
      )
    );
  }

  async parsePlatformsFromIgdb(options?: { field?: string }) {
    try {
      const token = await this.getIgdbToken();
      let count = 0;

      await igdbParser<IGDBExpandedPlatform>({
        token,
        action: "platforms",
        options: {
          fields: PLATFORM_QUERY_FIELDS,
          isCollectItems: false,
        },
        parsingCallback: async (items) => {
          for (const platform of items) {
            try {
              await this.upsertPlatformFromIgdb(platform, options?.field);
              count++;
            } catch (e) {
              this.logger.error(
                e,
                `Failed to upsert platform from IGDB: ${platform.id}`
              );
            }
          }
        },
      });

      this.logger.log(`Parsed ${count} platforms from IGDB`);

      return "Completed";
    } catch (err) {
      this.logger.error(err, `Failed to parse platforms from IGDB`);
      throw err;
    }
  }

  async parseGameFromIgdb(
    identifier: { igdbId?: number; slug?: string },
    options?: { parseImages?: boolean; field?: string; forceParse?: boolean }
  ) {
    try {
      if (!identifier.igdbId && !identifier.slug) {
        throw new BadRequestException("Either igdbId or slug must be provided");
      }

      const token = await this.getIgdbToken();

      return await this.parseSingleGameFromIgdb(identifier, token, options);
    } catch (err) {
      this.logger.error(
        err,
        `Failed to parse game from IGDB: ${identifier.igdbId ?? identifier.slug}`
      );
      throw err;
    }
  }

  async linkRelatedGames() {
    try {
      const games = await this.Games.find({
        "igdb.gameId": { $exists: true },
      })
        .select(
          "_id vndb igdb.gameId igdb.parent_game igdb.version_parent " +
            RELATED_GAME_ARRAY_FIELDS.map((field) => `igdb.${field}`).join(" ")
        )
        .lean();

      const idByIgdbId = new Map(
        games.map((game) => [game.igdb.gameId, game._id])
      );
      const editionLinks = buildEditionLinks(games);

      const now = new Date().toISOString();
      const bulkOps = [];

      for (const game of games) {
        if (game.vndb?.vnId) continue;

        const relatedGames: Record<string, unknown> = {};
        let hasAny = false;

        for (const field of RELATED_GAME_ARRAY_FIELDS) {
          const igdbIds = game.igdb[field] as number[] | undefined;
          if (!igdbIds?.length) continue;

          const resolved = igdbIds
            .map((igdbId) => idByIgdbId.get(igdbId))
            .filter((id): id is mongoose.Types.ObjectId => !!id);

          if (resolved.length) {
            relatedGames[field] = resolved;
            hasAny = true;
          }
        }

        if (game.igdb.parent_game) {
          const parentId = idByIgdbId.get(game.igdb.parent_game);
          if (parentId) {
            relatedGames.parent_game = parentId;
            hasAny = true;
          }
        }

        const editionLink = editionLinks.get(String(game._id));

        if (editionLink?.version_parent) {
          relatedGames.version_parent = editionLink.version_parent;
          hasAny = true;
        }

        if (editionLink?.editions.length) {
          relatedGames.editions = editionLink.editions;
          hasAny = true;
        }

        if (hasAny) {
          bulkOps.push({
            updateOne: {
              filter: { _id: game._id },
              update: { $set: { relatedGames, updatedAt: now } },
            },
          });
        }
      }

      this.logger.log(
        `Linking related games: ${bulkOps.length}/${games.length} games to update`
      );

      let updatedCount = 0;
      for (let i = 0; i < bulkOps.length; i += RELATED_GAMES_LINK_BATCH_SIZE) {
        const batch = bulkOps.slice(i, i + RELATED_GAMES_LINK_BATCH_SIZE);
        await this.Games.bulkWrite(batch);
        updatedCount += batch.length;

        this.logger.log(
          `Linked related games progress: ${updatedCount}/${bulkOps.length}`
        );
      }

      this.logger.log(
        `Linked related games for ${updatedCount}/${games.length} games`
      );

      return { matched: games.length, updated: updatedCount };
    } catch (err) {
      this.logger.error(err, "Failed to link related games");
      throw err;
    }
  }

  async deduplicateGameSlugs() {
    try {
      const duplicateGroups = await this.Games.aggregate<{
        _id: string;
        docs: {
          _id: mongoose.Types.ObjectId;
          createdAt: string;
        }[];
      }>([
        {
          $group: {
            _id: "$slug",
            docs: {
              $push: {
                _id: "$_id",
                createdAt: "$createdAt",
              },
            },
            count: { $sum: 1 },
          },
        },
        { $match: { count: { $gt: 1 } } },
      ]);

      const now = new Date().toISOString();
      const bulkOps = [];

      for (const group of duplicateGroups) {
        const [, ...rest] = [...group.docs].sort((a, b) =>
          a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0
        );

        rest.forEach((doc, index) => {
          bulkOps.push({
            updateOne: {
              filter: { _id: doc._id },
              update: {
                $set: { slug: `${group._id}-${index + 2}`, updatedAt: now },
              },
            },
          });
        });
      }

      if (bulkOps.length) {
        await this.Games.bulkWrite(bulkOps);
      }

      this.logger.log(
        `Deduplicated ${bulkOps.length} game slug(s) across ${duplicateGroups.length} collision group(s)`
      );

      return { collisions: duplicateGroups.length, renamed: bulkOps.length };
    } catch (err) {
      this.logger.error(err, "Failed to deduplicate game slugs");
      throw err;
    }
  }

  private async runSyncUpdatedGamesCron() {
    if (this.isSyncUpdatedGamesCronRunning) {
      this.logger.warn("IGDB games sync cron is already running");
      return;
    }

    this.isSyncUpdatedGamesCronRunning = true;

    try {
      const result = await this.syncGamesFromIgdb({
        limit: IGDB_GAMES_SYNC_UPDATED_LIMIT,
        delayMs: IGDB_GAMES_SYNC_UPDATED_DELAY_MS,
        concurrency: IGDB_GAMES_SYNC_TO_GAMES_CONCURRENCY,
      });

      if (!result?.changedCount) {
        this.logger.log("IGDB games sync cron finished without changes");
        return result;
      }

      this.logger.log(
        `IGDB games sync cron finished with ${result.changedCount} changes`
      );

      return result;
    } catch (err) {
      this.logger.error(err, "Failed to run IGDB games sync cron");
      throw err;
    } finally {
      this.isSyncUpdatedGamesCronRunning = false;
    }
  }

  private async sendArrayToS3(
    folder: S3Folder,
    slug: string,
    images: ({ url: string } | string)[]
  ) {
    const links: string[] = [];

    for (const i in images) {
      try {
        const _id = new mongoose.Types.ObjectId();
        if (!images?.[i]) continue;

        const url =
          typeof images[i] === "string"
            ? images[i]
            : getImageLink(images[i]?.url, "1080p");

        if (!url) continue;

        const response = await this.httpService.axiosRef({
          url,
          method: "GET",
          responseType: "arraybuffer",
        });

        if (!response.data.length) {
          this.logger.error("Image not found: " + url);
          continue;
        }

        const storedKey = await this.fileService.uploadFile(
          response.data,
          `${slug}/${_id}`,
          folder,
          "image/jpeg"
        );

        if (storedKey) {
          links.push(this.fileService.getPublicUrl(folder, storedKey));
        }
      } catch (e: any) {
        this.logger.error(
          "Image error: " +
            (e?.response?.status || e?.err?.message || "unknown")
        );
      }
    }

    return links;
  }

  private async clearExistingImages(folder: S3Folder, slug: string) {
    const existingKeys = await this.fileService.getAllKeys(folder, {
      prefix: slug + "/",
    });

    if (existingKeys.length) {
      await this.fileService.deleteFiles(existingKeys, folder);
    }
  }

  private async upsertPlatformFromIgdb(
    platform: IGDBExpandedPlatform,
    field?: string
  ) {
    if (
      field &&
      !UPDATABLE_PLATFORM_FIELDS.includes(field as UpdatablePlatformField)
    ) {
      throw new BadRequestException(
        `Unknown field: ${field}. Allowed: ${UPDATABLE_PLATFORM_FIELDS.join(", ")}`
      );
    }

    if (field) {
      const exists = await this.Platforms.exists({ igdbId: platform.id });
      if (!exists) {
        throw new NotFoundException(
          `Cannot update field "${field}": platform not found in platforms yet`
        );
      }
    }

    const now = new Date().toISOString();

    const update: Record<string, unknown> = {
      name: platform.name,
      slug: platform.slug,
      generation: platform.generation || null,
      ...(!!platform.platform_family && {
        family: {
          name: platform.platform_family.name,
          slug: platform.platform_family.slug,
        },
      }),
      ...(!!platform.platform_logo && {
        logo: getImageLink(platform.platform_logo.url, "thumb"),
      }),
      igdbId: platform.id,
      updateAt: now,
    };

    const setPayload = field
      ? { [field]: update[field], updateAt: now }
      : update;

    await this.Platforms.updateOne(
      { igdbId: platform.id },
      {
        $set: setPayload,
        $setOnInsert: { createdAt: now },
      },
      { upsert: !field }
    );
  }

  private async getIgdbToken() {
    const { data: authData } = await igdbAuth();
    const { access_token: token } = authData;

    if (!token) {
      throw new BadRequestException("There is no token to parse from IGDB");
    }

    return token;
  }

  private async parseSingleGameFromIgdb(
    identifier: { igdbId?: number; slug?: string },
    token: string,
    options?: { parseImages?: boolean; field?: string; forceParse?: boolean }
  ) {
    const { data } = await igdbAgent<IGDBExpandedGame[]>(
      getLink("games"),
      token,
      buildIgdbQueryParams(SINGLE_GAME_QUERY_FIELDS, {
        where: identifier.igdbId
          ? `id = ${identifier.igdbId}`
          : `slug = "${identifier.slug}"`,
        limit: 1,
      })
    );

    const igdbGame = data?.[0];

    if (!igdbGame) {
      throw new NotFoundException(
        `IGDB game not found: ${identifier.igdbId ?? identifier.slug}`
      );
    }

    const existingGame = await this.Games.findOne({
      "igdb.gameId": igdbGame.id,
    })
      .select(
        "_id slug type createdAt cover screenshots artworks isStopParsingPictures isStopParsing isCustom vndb themes"
      )
      .lean();

    return this.upsertGameFromIgdb(igdbGame, existingGame, {
      parseImages: options?.parseImages ?? true,
      field: options?.field,
      forceParse: options?.forceParse,
    });
  }

  private async parseGameImagesFromIgdb(
    igdbGame: IGDBExpandedGame,
    slug: string,
    existingGame?: Pick<
      GameDocument,
      | "cover"
      | "screenshots"
      | "artworks"
      | "isStopParsingPictures"
      | "isCustom"
    >,
    options?: { type?: ImageField; forceParse?: boolean }
  ) {
    const isFillOnly = !!existingGame?.isCustom;
    const isForced = !!options?.forceParse && !isFillOnly;
    if (existingGame?.isStopParsingPictures) {
      return;
    }

    const update: Partial<
      Pick<GameDocument, "cover" | "screenshots" | "artworks">
    > = {};

    const wants = (type: ImageField) => !options?.type || options.type === type;

    if (
      wants("cover") &&
      igdbGame.cover?.url &&
      (isForced || !existingGame?.cover)
    ) {
      try {
        await this.clearExistingImages(S3_FOLDERS.covers, slug);
        const [link] = await this.sendArrayToS3(S3_FOLDERS.covers, slug, [
          getImageLink(igdbGame.cover.url, "cover_big", 2),
        ]);

        if (link) {
          update.cover = link;
        }
      } catch (e) {
        this.logger.error(e, `Failed to parse cover for game: ${slug}`);
      }
    }

    if (wants("screenshots")) {
      const screenshotsCount = igdbGame.screenshots?.length || 0;
      const storedCount = existingGame?.screenshots?.length || 0;
      if (
        isForced ||
        (isFillOnly ? !storedCount : storedCount !== screenshotsCount)
      ) {
        try {
          await this.clearExistingImages(S3_FOLDERS.screenshots, slug);
          update.screenshots = await this.sendArrayToS3(
            S3_FOLDERS.screenshots,
            slug,
            igdbGame.screenshots || []
          );
        } catch (e) {
          this.logger.error(e, `Failed to parse screenshots for game: ${slug}`);
        }
      }
    }

    if (wants("artworks")) {
      const artworksCount = igdbGame.artworks?.length || 0;
      const storedCount = existingGame?.artworks?.length || 0;
      if (
        isForced ||
        (isFillOnly ? !storedCount : storedCount !== artworksCount)
      ) {
        try {
          await this.clearExistingImages(S3_FOLDERS.artworks, slug);
          update.artworks = await this.sendArrayToS3(
            S3_FOLDERS.artworks,
            slug,
            igdbGame.artworks || []
          );
        } catch (e) {
          this.logger.error(e, `Failed to parse artworks for game: ${slug}`);
        }
      }
    }

    if (Object.keys(update).length) {
      try {
        await this.Games.updateOne(
          { "igdb.gameId": igdbGame.id },
          { $set: update }
        );
      } catch (e) {
        this.logger.error(e, `Failed to save parsed images for game: ${slug}`);
      }
    }
  }

  private async upsertGameFromIgdb(
    igdbGame: IGDBExpandedGame,
    existingGame?: Pick<
      GameDocument,
      | "_id"
      | "slug"
      | "type"
      | "createdAt"
      | "cover"
      | "screenshots"
      | "artworks"
      | "isStopParsingPictures"
      | "isStopParsing"
      | "isCustom"
      | "vndb"
      | "themes"
    >,
    options?: TUpsertOptions
  ) {
    if (existingGame?.vndb?.vnId) {
      this.logger.log(`Skipped game with VNDB data: ${existingGame.slug}`);
      return existingGame.slug + " skipped";
    }

    if (existingGame?.isStopParsing) {
      this.logger.log(`Skipped game with isStopParsing: ${existingGame.slug}`);
      return existingGame.slug + " skipped";
    }

    if (!existingGame && options?.matchNew && !options.field) {
      const outcome = await this.matchNewIgdbGame(igdbGame);

      if (outcome) return outcome;
    }

    if (
      options?.field &&
      !ALL_UPDATABLE_GAME_FIELDS.includes(
        options.field as (typeof ALL_UPDATABLE_GAME_FIELDS)[number]
      )
    ) {
      throw new BadRequestException(
        `Unknown field: ${options.field}. Allowed: ${ALL_UPDATABLE_GAME_FIELDS.join(", ")}`
      );
    }

    if (options?.field && !existingGame) {
      throw new NotFoundException(
        `Cannot update field "${options.field}": game not found in games yet`
      );
    }

    if (options?.field && IMAGE_FIELDS.includes(options.field as ImageField)) {
      await this.parseGameImagesFromIgdb(
        igdbGame,
        igdbGame.slug,
        existingGame,
        {
          type: options.field as ImageField,
          forceParse: options.forceParse,
        }
      );

      this.logger.log(
        `Parsed field "${options.field}" for game from IGDB: ${igdbGame.slug}`
      );

      return igdbGame.slug + " parsed";
    }

    if (options?.field === HYPES_FIELD) {
      await this.Games.updateOne(
        { "igdb.gameId": igdbGame.id },
        {
          $set: {
            "igdb.hypes": igdbGame.hypes,
            updatedAt: new Date().toISOString(),
          },
        }
      );

      this.logger.log(
        `Parsed field "${options.field}" for game from IGDB: ${igdbGame.slug}`
      );

      return igdbGame.slug + " parsed";
    }

    const platformIds = await this.Platforms.find({
      igdbId: { $in: igdbGame.platforms || [] },
    }).select("_id igdbId");

    const now = new Date().toISOString();

    const externalPagesFromIgdb = (igdbGame.external_games || []).map(
      (externalGame) => ({
        name:
          externalGameSourceNames[externalGame.external_game_source] ??
          parseStoreNameFromUrl(externalGame.url),
        uid: externalGame.uid,
        url: externalGame.url ?? null,
      })
    );

    const hasSteamStore = externalPagesFromIgdb.some(
      (store) => store.name === "Steam"
    );

    const steamFromWebsites = hasSteamStore
      ? null
      : findSteamAppInfo((igdbGame.websites || []).map((site) => site.url));

    const externalPages = steamFromWebsites
      ? mergeSteamStore(externalPagesFromIgdb, steamFromWebsites)
      : externalPagesFromIgdb;

    const resolvedSlug =
      !options?.field || options.field === "slug"
        ? await this.resolveUniqueSlug(igdbGame.slug, existingGame?._id)
        : igdbGame.slug;

    const update = {
      slug: resolvedSlug,
      name: igdbGame.name,
      nameNormalized: normalizeTitle(igdbGame.name),
      type:
        igdbGame.game_type?.type ||
        (igdbGame.category !== undefined
          ? categoryTypeNames[igdbGame.category]
          : undefined) ||
        existingGame?.type ||
        null,
      storyline: igdbGame.storyline,
      summary: igdbGame.summary,
      modes: (igdbGame.game_modes || []).map((mode) => mode.name),
      genres: (igdbGame.genres || []).map((genre) => genre.name),
      keywords: (igdbGame.keywords || []).map((keyword) => keyword.name),
      themes: (igdbGame.themes || []).map((theme) => theme.name),
      companies: (igdbGame.involved_companies || []).map((comp) => ({
        name: comp.company?.name,
        developer: comp.developer,
        publisher: comp.publisher,
        porting: comp.porting,
        supporting: comp.supporting,
      })),
      websites: (igdbGame.websites || []).map((site) => site.url),
      franchises: mergeFranchises(
        igdbGame.franchises,
        igdbGame.franchise,
        igdbGame.collections
      ).map((franchise) => franchise.name),
      videos: (igdbGame.videos || []).map(
        (video) => `https://www.youtube.com/watch?v=${video.video_id}`
      ),
      alternative_names: (igdbGame.alternative_names || []).map(
        (alt) => alt.name
      ),
      first_release: igdbGame.first_release_date,
      release_dates: (igdbGame.release_dates || []).map((date) => ({
        date: date.date,
        human: date.human ?? "TBD",
        month: date.m,
        year: date.y,
        platformId: platformIds.find((plat) => plat.igdbId === date.platform)
          ?._id,
        region: date.release_region,
      })),
      platformIds: platformIds.map((plat) => plat._id),
      status: gameStatusNames[igdbGame.status ?? 0] || null,
      versionTitle: igdbGame.version_title || null,
      game_engines: (igdbGame.game_engines || []).map((engine) => engine.name),
      player_perspectives: (igdbGame.player_perspectives || []).map(
        (perspective) => perspective.name
      ),
      multiplayer_modes: (igdbGame.multiplayer_modes || []).map((mode) => ({
        platformId: platformIds.find((plat) => plat.igdbId === mode.platform)
          ?._id,
        campaignCoop: mode.campaigncoop,
        dropIn: mode.dropin,
        lanCoop: mode.lancoop,
        offlineCoop: mode.offlinecoop,
        offlineCoopMax: mode.offlinecoopmax,
        offlineMax: mode.offlinemax,
        onlineCoop: mode.onlinecoop,
        onlineCoopMax: mode.onlinecoopmax,
        onlineMax: mode.onlinemax,
        splitscreen: mode.splitscreen,
        splitscreenOnline: mode.splitscreenonline,
      })),
      ageRatings: (igdbGame.age_ratings || [])
        .filter(
          (rating) =>
            rating.organization?.name && rating.rating_category?.rating
        )
        .map((rating) => ({
          organization: rating.organization.name,
          rating: rating.rating_category.rating,
          synopsis: rating.synopsis,
        })),
      languages: Array.from(
        new Set(
          (igdbGame.language_supports || [])
            .map((support) => support.language?.name)
            .filter((name): name is string => !!name)
        )
      ),
      externalPages,
      igdb: {
        gameId: igdbGame.id,
        total_rating: igdbGame.total_rating,
        total_rating_count: igdbGame.total_rating_count,
        aggregated_rating: igdbGame.aggregated_rating,
        aggregated_rating_count: igdbGame.aggregated_rating_count,
        rating: igdbGame.rating,
        rating_count: igdbGame.rating_count,
        hypes: igdbGame.hypes,
        screenshotsCount: igdbGame.screenshots?.length || 0,
        artworksCount: igdbGame.artworks?.length || 0,
        status: igdbGame.status ?? 0,
        version_parent: igdbGame.version_parent ?? null,
        parent_game: igdbGame.parent_game ?? null,
        url: igdbGame.url,
        genres: (igdbGame.genres || []).map((genre) => genre.id),
        keywords: (igdbGame.keywords || []).map((keyword) => keyword.id),
        themes: (igdbGame.themes || []).map((theme) => theme.id),
        modes: (igdbGame.game_modes || []).map((mode) => mode.id),
        websites: (igdbGame.websites || []).map((site) => site.id),
        release_dates: (igdbGame.release_dates || []).map((date) => date.id),
        platforms: igdbGame.platforms || [],
        involved_companies: (igdbGame.involved_companies || []).map(
          (comp) => comp.id
        ),
        game_type: igdbGame.game_type?.id,
        cover: igdbGame.cover ? [igdbGame.cover.id] : [],
        screenshots: (igdbGame.screenshots || []).map((s) => s.id),
        artworks: (igdbGame.artworks || []).map((a) => a.id),
        franchises: mergeFranchises(
          igdbGame.franchises,
          igdbGame.franchise,
          igdbGame.collections
        ).map((f) => f.id),
        videos: (igdbGame.videos || []).map((v) => v.id),
        alternative_names: (igdbGame.alternative_names || []).map((a) => a.id),
        game_engines: (igdbGame.game_engines || []).map((engine) => engine.id),
        player_perspectives: (igdbGame.player_perspectives || []).map(
          (perspective) => perspective.id
        ),
        dlcs: igdbGame.dlcs || [],
        expansions: igdbGame.expansions || [],
        standalone_expansions: igdbGame.standalone_expansions || [],
        bundles: igdbGame.bundles || [],
        expanded_games: igdbGame.expanded_games || [],
        forks: igdbGame.forks || [],
        ports: igdbGame.ports || [],
        remakes: igdbGame.remakes || [],
        remasters: igdbGame.remasters || [],
        similar_games: igdbGame.similar_games || [],
      },
      createdAt: existingGame?.createdAt || now,
      updatedAt: now,
    };

    const setPayload = options?.field
      ? {
          [options.field]: update[options.field as keyof typeof update],
          updatedAt: update.updatedAt,
        }
      : existingGame?.isCustom
        ? await this.getFillOnlyPayload(existingGame._id, update)
        : update;

    const unsetPayload =
      options?.forceParse && !options.field && !existingGame?.isCustom
        ? Object.fromEntries(
            Object.entries(update)
              .filter(([, value]) => value === undefined)
              .map(([key]) => [key, ""])
          )
        : {};

    const result = await this.Games.updateOne(
      { "igdb.gameId": igdbGame.id },
      withGameDerivedFields({
        $set: setPayload,
        ...(Object.keys(unsetPayload).length && { $unset: unsetPayload }),
      }),
      { upsert: !options?.field }
    );
    const nextThemes = (setPayload as Record<string, unknown>).themes;

    await refreshCharactersForAdultChange(
      { games: this.Games, characters: this.Characters },
      {
        gameId: existingGame?._id ?? result.upsertedId ?? null,
        wasAdult: gameIsAdult(existingGame?.themes),
        isAdultAfter:
          "themes" in unsetPayload
            ? false
            : nextThemes === undefined
              ? gameIsAdult(existingGame?.themes)
              : gameIsAdult(nextThemes),
      }
    );

    if (options?.parseImages) {
      await this.parseGameImagesFromIgdb(
        igdbGame,
        existingGame?.isCustom ? existingGame.slug : update.slug,
        existingGame,
        { forceParse: options.forceParse }
      );
    }

    this.logger.log(
      options?.field
        ? `Parsed field "${options.field}" for game from IGDB: ${update.slug}`
        : `Parsed game from IGDB: ${update.slug}`
    );

    return update.slug + " parsed";
  }

  private async matchNewIgdbGame(igdbGame: IGDBExpandedGame) {
    const [platforms, platformSlugById] = await Promise.all([
      this.Platforms.find({ igdbId: { $in: igdbGame.platforms || [] } })
        .select("slug")
        .lean(),
      this.gameMatcher.getPlatformSlugById(),
    ]);
    if (!normalizeTitle(igdbGame.name)) return null;

    const subject = toIgdbMatchSubject(
      igdbGame,
      platforms.map(({ slug }) => slug)
    );
    const { candidatesBySubject, sharedTitles } =
      await this.gameMatcher.findCandidates([subject]);
    const found = candidatesBySubject.get(subject.id) ?? [];
    const linked = await this.Games.find({
      _id: { $in: found.map(({ _id }) => _id) },
      "igdb.gameId": { $exists: true, $ne: null },
    })
      .select("igdb.gameId")
      .lean();
    const candidates = withoutOtherIgdbGames(
      found,
      new Map(linked.map((game) => [String(game._id), game.igdb!.gameId])),
      igdbGame.id
    );
    const result = resolveMatch(
      subject,
      candidates,
      { platformSlugById, sharedTitles },
      IGDB_MATCH_PROFILE
    );

    if (result.verdict === "absent") return null;

    if (
      result.verdict === "matched" &&
      result.winner &&
      (process.env.IGDB_AUTO_LINK === "true" || isConfirmedIgdbMatch(result))
    ) {
      await this.Games.updateOne(
        { _id: result.winner._id },
        { $set: { "igdb.gameId": igdbGame.id } }
      );
      this.logger.log(
        `Linked IGDB ${igdbGame.id} to existing game: ${result.winner.slug}`
      );

      return result.winner.slug + " linked";
    }

    await this.conflicts.record("igdb", [
      {
        externalId: String(igdbGame.id),
        externalName: igdbGame.name,
        reason: result.reason,
        candidates: result.candidates.slice(0, IGDB_CONFLICT_CANDIDATES_LIMIT),
      },
    ]);
    this.logger.warn(
      `IGDB ${igdbGame.id} (${igdbGame.slug}) waits in conflicts: ${result.reason ?? "matched, auto-link off"}`
    );

    return igdbGame.slug + " conflict";
  }

  private async getFillOnlyPayload(
    gameId: mongoose.Types.ObjectId,
    update: Record<string, unknown>
  ) {
    const current = await this.Games.findById(gameId).lean();

    return Object.fromEntries(
      Object.entries(update).filter(
        ([key]) =>
          key === "igdb" ||
          key === "updatedAt" ||
          (key !== "slug" &&
            isEmptyValue((current as Record<string, unknown> | null)?.[key]))
      )
    );
  }

  private async describeConflict(
    externalId: string
  ): Promise<IConflictSubject | null> {
    const igdbId = Number(externalId);

    if (!Number.isInteger(igdbId)) return null;

    const token = await this.getIgdbToken();
    const { data } = await igdbAgent<IGDBExpandedGame[]>(
      getLink("games"),
      token,
      buildIgdbQueryParams(SINGLE_GAME_QUERY_FIELDS, {
        where: `id = ${igdbId}`,
        limit: 1,
      })
    );
    const igdbGame = data?.[0];

    if (!igdbGame) return null;

    const platforms = await this.Platforms.find({
      igdbId: { $in: igdbGame.platforms || [] },
    })
      .select("_id")
      .lean();
    const subject = toIgdbMatchSubject(igdbGame, []);

    return {
      name: igdbGame.name,
      originalName: igdbGame.name,
      alternativeNames: subject.alternativeNames,
      description: subject.description,
      released: subject.releaseDates[0] ?? null,
      developers: subject.developers,
      platformIds: platforms.map(({ _id }) => String(_id)),
      lengthMinutes: null,
      cover: igdbGame.cover?.url
        ? getImageLink(igdbGame.cover.url, "cover_big", 2)
        : null,
      isExplicitCover: false,
      url: igdbGame.url ?? null,
    };
  }

  private async applyConflictDecisions(
    decisions: IConflictDecision[]
  ): Promise<Map<string, Types.ObjectId>> {
    const token = await this.getIgdbToken();

    for (const { externalId, decision, winner } of decisions) {
      const igdbId = Number(externalId);

      try {
        if (decision === "match") {
          if (!winner) continue;

          const linked = await this.Games.updateOne(
            {
              _id: winner,
              $or: [
                { "igdb.gameId": { $exists: false } },
                { "igdb.gameId": null },
                { "igdb.gameId": igdbId },
              ],
            },
            { $set: { "igdb.gameId": igdbId } }
          );

          if (!linked.matchedCount) continue;
        }

        await this.parseSingleGameFromIgdb({ igdbId }, token, {
          parseImages: true,
        });
      } catch (e) {
        this.logger.error(e, `Failed to apply IGDB conflict ${externalId}`);
      }
    }

    const games = await this.Games.find({
      "igdb.gameId": {
        $in: decisions.map(({ externalId }) => Number(externalId)),
      },
    })
      .select("_id igdb.gameId")
      .lean();

    return new Map(games.map((game) => [String(game.igdb.gameId), game._id]));
  }

  private async resolveUniqueSlug(
    candidateSlug: string,
    excludeId?: mongoose.Types.ObjectId
  ): Promise<string> {
    let slug = candidateSlug;
    let suffix = 2;

    while (
      await this.Games.exists({
        slug,
        ...(excludeId && { _id: { $ne: excludeId } }),
      })
    ) {
      slug = `${candidateSlug}-${suffix}`;
      suffix++;
    }

    if (slug !== candidateSlug) {
      this.logger.warn(
        `Slug collision for "${candidateSlug}", using "${slug}" instead`
      );
    }

    return slug;
  }

  async backfillCharactersFromIgdb(options?: {
    limit?: number;
    delayMs?: number;
    concurrency?: number;
    parseImages?: boolean;
    field?: string;
    forceParse?: boolean;
    skipCheckpoint?: boolean;
    maxItems?: number;
  }) {
    try {
      const token = await this.getIgdbToken();

      let processedCount = 0;
      let seenCount = 0;
      let checkpoint = 0;

      const isCheckpointed = !options?.skipCheckpoint && !options?.maxItems;

      if (isCheckpointed) {
        await this.markBackfillStarted("characters");
      }

      await igdbParser<IGDBExpandedCharacter>({
        token,
        action: "characters",
        options: {
          limit: options?.limit || DEFAULT_IGDB_SYNC_LIMIT,
          delayMs: options?.delayMs ?? DEFAULT_IGDB_SYNC_DELAY_MS,
          sort: "updated_at asc",
          fields: CHARACTER_QUERY_FIELDS,
          isCollectItems: false,
        },
        parsingCallback: async (allItems, page) => {
          const items = options?.maxItems
            ? allItems.slice(0, Math.max(options.maxItems - seenCount, 0))
            : allItems;
          seenCount += items.length;

          const existingCharactersByIgdbId =
            await this.getExistingCharactersByIgdbId(items, options?.field);

          const itemsToProcess =
            options?.field && !options?.forceParse
              ? items.filter((igdbCharacter) => {
                  const existingCharacter = existingCharactersByIgdbId.get(
                    igdbCharacter.id
                  );
                  return (
                    !existingCharacter ||
                    isFieldValueEmpty(
                      (existingCharacter as unknown as Record<string, unknown>)[
                        options.field
                      ]
                    )
                  );
                })
              : items;

          await runWithConcurrency(
            itemsToProcess,
            options?.concurrency || DEFAULT_GAMES_SYNC_CONCURRENCY,
            async (igdbCharacter) => {
              try {
                await this.upsertCharacterFromIgdb(
                  igdbCharacter,
                  existingCharactersByIgdbId.get(igdbCharacter.id),
                  {
                    parseImages: options?.parseImages ?? false,
                    field: options?.field,
                    forceParse: options?.forceParse,
                  }
                );
                processedCount++;
              } catch (e) {
                this.logger.error(
                  e,
                  `Failed to upsert character from IGDB during backfill: ${igdbCharacter.id}`
                );
              }
            }
          );

          this.logger.log(
            `IGDB characters backfill progress: page ${page.page}, processed ${processedCount}/${options?.maxItems || page.total}`
          );

          if (isCheckpointed) {
            checkpoint = getMaxUpdatedAt(items, checkpoint);
            await this.setBackfillProgress("characters", checkpoint);
          }

          if (options?.maxItems && seenCount >= options.maxItems) return false;
        },
      });

      if (isCheckpointed) {
        await this.markBackfillCompleted("characters", checkpoint);
      }

      this.logger.log(
        `IGDB characters backfill finished, processed ${processedCount} characters`
      );

      return {
        processedCount,
        lastUpdatedAt: checkpoint,
      };
    } catch (err) {
      this.logger.error(err, "Failed to backfill characters from IGDB");
      throw err;
    }
  }

  async syncCharactersFromIgdb(options?: TIgdbSyncOptions) {
    const lock = await withDbLock(this.Games.db, "igdb-characters-sync", () =>
      this.runCharactersSync(options)
    );

    if (!lock.locked) {
      this.logger.warn(
        "IGDB characters sync skipped: it is running in another process"
      );
      return;
    }

    return lock.result;
  }

  private async runCharactersSync(options?: TIgdbSyncOptions) {
    try {
      const token = await this.getIgdbToken();

      const state = await this.getBackfillState("characters");
      if (!state?.backfillCompleted) {
        throw new BadRequestException(
          "IGDB characters backfill must complete before sync can run"
        );
      }

      let checkpoint = await this.getSyncCheckpoint("characters");
      let changedCount = 0;

      await igdbParser<IGDBExpandedCharacter>({
        token,
        action: "characters",
        options: {
          limit: options?.limit || DEFAULT_IGDB_SYNC_LIMIT,
          delayMs: options?.delayMs ?? DEFAULT_IGDB_SYNC_DELAY_MS,
          where: `updated_at > ${checkpoint}`,
          sort: "updated_at asc",
          fields: CHARACTER_QUERY_FIELDS,
          isCollectItems: false,
        },
        parsingCallback: async (items) => {
          const existingCharactersByIgdbId =
            await this.getExistingCharactersByIgdbId(items, options?.field);

          await runWithConcurrency(
            items,
            options?.concurrency || DEFAULT_GAMES_SYNC_CONCURRENCY,
            async (igdbCharacter) => {
              try {
                await this.upsertCharacterFromIgdb(
                  igdbCharacter,
                  existingCharactersByIgdbId.get(igdbCharacter.id),
                  {
                    parseImages: options?.parseImages ?? true,
                    field: options?.field,
                    forceParse: options?.forceParse,
                  }
                );
                changedCount++;
              } catch (e) {
                this.logger.error(
                  e,
                  `Failed to upsert character from IGDB: ${igdbCharacter.id}`
                );
              }
            }
          );

          checkpoint = getMaxUpdatedAt(items, checkpoint);
          await this.setSyncCheckpoint("characters", checkpoint);
        },
      });

      return { changedCount, lastUpdatedAt: checkpoint };
    } catch (err) {
      this.logger.error(err, "Failed to sync characters from IGDB");
      throw err;
    }
  }

  async parseCharacterFromIgdb(
    identifier: { igdbId?: number; slug?: string },
    options?: { parseImages?: boolean; field?: string; forceParse?: boolean }
  ) {
    try {
      if (!identifier.igdbId && !identifier.slug) {
        throw new BadRequestException("Either igdbId or slug must be provided");
      }

      const token = await this.getIgdbToken();

      const { data } = await igdbAgent<IGDBExpandedCharacter[]>(
        getLink("characters"),
        token,
        buildIgdbQueryParams(CHARACTER_QUERY_FIELDS, {
          where: identifier.igdbId
            ? `id = ${identifier.igdbId}`
            : `slug = "${identifier.slug}"`,
          limit: 1,
        })
      );

      const igdbCharacter = data?.[0];

      if (!igdbCharacter) {
        throw new NotFoundException(
          `IGDB character not found: ${identifier.igdbId ?? identifier.slug}`
        );
      }

      const existingCharacter = await this.Characters.findOne({
        "igdb.characterId": igdbCharacter.id,
      })
        .select("_id slug createdAt mugShot igdb")
        .lean();

      return this.upsertCharacterFromIgdb(igdbCharacter, existingCharacter, {
        parseImages: options?.parseImages ?? true,
        field: options?.field,
        forceParse: options?.forceParse,
      });
    } catch (err) {
      this.logger.error(
        err,
        `Failed to parse character from IGDB: ${identifier.igdbId ?? identifier.slug}`
      );
      throw err;
    }
  }

  async linkGameCharacters() {
    try {
      const characters = await this.Characters.find({
        "igdb.characterId": { $exists: true },
      })
        .select("_id gameIds igdb.games")
        .lean();

      const games = await this.Games.find({
        "igdb.gameId": { $exists: true },
        "vndb.vnId": { $in: [null, ""] },
      })
        .select("_id characters igdb.gameId")
        .lean();

      const gameIdByIgdbId = new Map(
        games.map((game) => [game.igdb.gameId, game._id])
      );
      const characterIdsByGameId = new Map<string, mongoose.Types.ObjectId[]>();

      const now = new Date().toISOString();
      const characterOps = [];
      const adultGameKeys = new Set(
        (await getAdultGameIds(this.Games)).map((id) => id.toString())
      );

      for (const character of characters) {
        const resolved = (character.igdb?.games || [])
          .map((igdbGameId) => gameIdByIgdbId.get(igdbGameId))
          .filter((id): id is mongoose.Types.ObjectId => !!id);

        for (const gameId of resolved) {
          const key = gameId.toString();
          const bucket = characterIdsByGameId.get(key);

          if (bucket) {
            bucket.push(character._id);
          } else {
            characterIdsByGameId.set(key, [character._id]);
          }
        }

        if (!isSameObjectIdList(character.gameIds, resolved)) {
          characterOps.push({
            updateOne: {
              filter: { _id: character._id },
              update: {
                $set: {
                  gameIds: resolved,
                  isAdult: resolved.some((id) => adultGameKeys.has(id.toString())),
                  updatedAt: now,
                },
              },
            },
          });
        }
      }

      const gameOps = [];

      for (const game of games) {
        const resolved = characterIdsByGameId.get(game._id.toString()) || [];

        if (isSameObjectIdList(game.characters, resolved)) continue;

        gameOps.push({
          updateOne: {
            filter: { _id: game._id },
            update: { $set: { characters: resolved, updatedAt: now } },
          },
        });
      }

      this.logger.log(
        `Linking game characters: ${characterOps.length}/${characters.length} characters and ${gameOps.length}/${games.length} games to update`
      );

      for (
        let i = 0;
        i < characterOps.length;
        i += CHARACTER_GAMES_LINK_BATCH_SIZE
      ) {
        await this.Characters.bulkWrite(
          characterOps.slice(i, i + CHARACTER_GAMES_LINK_BATCH_SIZE)
        );
      }

      for (
        let i = 0;
        i < gameOps.length;
        i += CHARACTER_GAMES_LINK_BATCH_SIZE
      ) {
        await this.Games.bulkWrite(
          gameOps.slice(i, i + CHARACTER_GAMES_LINK_BATCH_SIZE)
        );
      }

      this.logger.log(
        `Linked ${characterOps.length} character(s) to ${gameOps.length} game(s)`
      );

      return {
        charactersMatched: characters.length,
        charactersUpdated: characterOps.length,
        gamesMatched: games.length,
        gamesUpdated: gameOps.length,
      };
    } catch (err) {
      this.logger.error(err, "Failed to link game characters");
      throw err;
    }
  }

  @Cron(IGDB_CHARACTERS_SYNC_CRON, IGDB_CHARACTERS_SYNC_CRON_OPTIONS)
  async syncUpdatedCharactersCron() {
    return runCronExclusive(() =>
      runInCronLogContext(this.pino, "igdb-characters-sync", () =>
        this.metrics.trackSync("igdb-characters-sync", () =>
          this.runSyncUpdatedCharactersCron()
        )
      )
    );
  }

  @Cron(
    IGDB_CHARACTERS_LINK_GAMES_CRON,
    IGDB_CHARACTERS_LINK_GAMES_CRON_OPTIONS
  )
  async linkGameCharactersCron() {
    return runCronExclusive(() =>
      runInCronLogContext(this.pino, "igdb-characters-link-games", () =>
        this.metrics.trackSync("igdb-characters-link-games", () =>
          this.linkGameCharacters()
        )
      )
    );
  }

  private async runSyncUpdatedCharactersCron() {
    if (this.isSyncUpdatedCharactersCronRunning) {
      this.logger.warn("IGDB characters sync cron is already running");
      return;
    }

    this.isSyncUpdatedCharactersCronRunning = true;

    try {
      const result = await this.syncCharactersFromIgdb({
        limit: IGDB_CHARACTERS_SYNC_UPDATED_LIMIT,
        delayMs: IGDB_CHARACTERS_SYNC_UPDATED_DELAY_MS,
        concurrency: IGDB_CHARACTERS_SYNC_TO_CHARACTERS_CONCURRENCY,
      });

      if (!result?.changedCount) {
        this.logger.log("IGDB characters sync cron finished without changes");
        return result;
      }

      this.logger.log(
        `IGDB characters sync cron finished with ${result.changedCount} changes`
      );

      return result;
    } catch (err) {
      this.logger.error(err, "Failed to run IGDB characters sync cron");
      throw err;
    } finally {
      this.isSyncUpdatedCharactersCronRunning = false;
    }
  }

  private async getExistingCharactersByIgdbId(
    items: IGDBExpandedCharacter[],
    field?: string
  ) {
    const existingCharacters = await this.Characters.find({
      "igdb.characterId": { $in: items.map((item) => item.id) },
    })
      .select("_id slug createdAt mugShot igdb" + (field ? ` ${field}` : ""))
      .lean();

    return new Map(
      existingCharacters.map((character) => [
        character.igdb.characterId,
        character,
      ])
    );
  }

  private async parseCharacterMugShotFromIgdb(
    igdbCharacter: IGDBExpandedCharacter,
    existingCharacter?: Pick<CharacterDocument, "mugShot" | "igdb">,
    options?: { forceParse?: boolean }
  ) {
    if (!igdbCharacter.mug_shot?.url) return;

    const isUnchanged =
      !!existingCharacter?.mugShot &&
      existingCharacter.igdb?.mug_shot === igdbCharacter.mug_shot.id;

    if (isUnchanged && !options?.forceParse) return;

    const key = String(igdbCharacter.id);

    try {
      await this.clearExistingImages(S3_FOLDERS.characters, key);

      const [link] = await this.sendArrayToS3(S3_FOLDERS.characters, key, [
        getImageLink(igdbCharacter.mug_shot.url, "cover_big", 2),
      ]);

      if (!link) return;

      await this.Characters.updateOne(
        { "igdb.characterId": igdbCharacter.id },
        { $set: { mugShot: link } }
      );
    } catch (e) {
      this.logger.error(
        e,
        `Failed to parse mug shot for character: ${igdbCharacter.slug}`
      );
    }
  }

  private async upsertCharacterFromIgdb(
    igdbCharacter: IGDBExpandedCharacter,
    existingCharacter?: Pick<
      CharacterDocument,
      "_id" | "slug" | "createdAt" | "mugShot" | "igdb"
    >,
    options?: { parseImages?: boolean; field?: string; forceParse?: boolean }
  ) {
    if (
      options?.field &&
      !ALL_UPDATABLE_CHARACTER_FIELDS.includes(
        options.field as UpdatableCharacterField
      )
    ) {
      throw new BadRequestException(
        `Unknown field: ${options.field}. Allowed: ${ALL_UPDATABLE_CHARACTER_FIELDS.join(", ")}`
      );
    }

    if (options?.field && !existingCharacter) {
      throw new NotFoundException(
        `Cannot update field "${options.field}": character not found in characters yet`
      );
    }

    if (options?.field === CHARACTER_MUG_SHOT_FIELD) {
      await this.parseCharacterMugShotFromIgdb(
        igdbCharacter,
        existingCharacter,
        {
          forceParse: options.forceParse,
        }
      );

      this.logger.log(
        `Parsed field "${options.field}" for character from IGDB: ${igdbCharacter.slug}`
      );

      return igdbCharacter.slug + " parsed";
    }

    const now = new Date().toISOString();
    const { isListed } = getCharacterDerivedFields(
      { name: igdbCharacter.name, slug: igdbCharacter.slug },
      []
    );

    const update = {
      name: igdbCharacter.name,
      slug: igdbCharacter.slug,
      isListed,
      akas: igdbCharacter.akas || [],
      description: igdbCharacter.description ?? null,
      gender: igdbCharacter.character_gender?.name ?? null,
      species: igdbCharacter.character_species?.name ?? null,
      countryName: igdbCharacter.country_name ?? null,
      igdb: {
        characterId: igdbCharacter.id,
        games: igdbCharacter.games || [],
        mug_shot: igdbCharacter.mug_shot?.id ?? null,
        character_gender: igdbCharacter.character_gender?.id ?? null,
        character_species: igdbCharacter.character_species?.id ?? null,
        url: igdbCharacter.url ?? null,
        checksum: igdbCharacter.checksum ?? null,
      },
      createdAt: existingCharacter?.createdAt || now,
      updatedAt: now,
    };

    const setPayload = options?.field
      ? {
          [options.field]: update[options.field as keyof typeof update],
          updatedAt: update.updatedAt,
        }
      : update;

    await this.Characters.updateOne(
      { "igdb.characterId": igdbCharacter.id },
      options?.field
        ? { $set: setPayload }
        : { $set: setPayload, $setOnInsert: { isAdult: false } },
      { upsert: !options?.field }
    );

    if (options?.parseImages) {
      await this.parseCharacterMugShotFromIgdb(
        igdbCharacter,
        existingCharacter,
        {
          forceParse: options.forceParse,
        }
      );
    }

    this.logger.log(
      options?.field
        ? `Parsed field "${options.field}" for character from IGDB: ${update.slug}`
        : `Parsed character from IGDB: ${update.slug}`
    );

    return update.slug + " parsed";
  }

  private async getSyncCheckpoint(type: ParserType) {
    const state = await this.SyncStateModel.findOne({
      parserType: type,
    }).lean();

    return state?.lastUpdatedAt || 0;
  }

  private async getBackfillState(type: ParserType) {
    return this.SyncStateModel.findOne({
      parserType: type,
    }).lean();
  }

  private async markBackfillStarted(type: ParserType) {
    const now = new Date().toISOString();

    return this.SyncStateModel.findOneAndUpdate(
      { parserType: type },
      {
        $set: {
          backfillCompleted: false,
          lastRunAt: now,
          updatedAt: now,
        },
        $setOnInsert: {
          createdAt: now,
          backfillUpdatedAt: 0,
          lastUpdatedAt: 0,
        },
      },
      { new: true, upsert: true }
    );
  }

  private async setBackfillProgress(
    type: ParserType,
    backfillUpdatedAt: number
  ) {
    const now = new Date().toISOString();

    return this.SyncStateModel.findOneAndUpdate(
      { parserType: type },
      {
        $set: {
          backfillUpdatedAt,
          lastRunAt: now,
          updatedAt: now,
        },
      },
      { new: true, upsert: true }
    );
  }

  private async markBackfillCompleted(type: ParserType, lastUpdatedAt: number) {
    const now = new Date().toISOString();

    return this.SyncStateModel.findOneAndUpdate(
      { parserType: type },
      {
        $set: {
          backfillCompleted: true,
          backfillUpdatedAt: lastUpdatedAt,
          lastUpdatedAt,
          lastRunAt: now,
          updatedAt: now,
        },
      },
      { new: true, upsert: true }
    );
  }

  private async setSyncCheckpoint(type: ParserType, lastUpdatedAt: number) {
    const now = new Date().toISOString();

    return this.SyncStateModel.findOneAndUpdate(
      { parserType: type },
      {
        $set: {
          lastUpdatedAt,
          lastRunAt: now,
          updatedAt: now,
        },
        $setOnInsert: {
          createdAt: now,
        },
      },
      { new: true, upsert: true }
    );
  }
}

interface IGDBExpandedPlatform {
  id: number;
  name: string;
  slug: string;
  generation?: number;
  created_at?: number;
  platform_family?: { name: string; slug: string };
  platform_logo?: { url: string };
}

interface IGDBExpandedGame {
  id: number;
  name: string;
  slug: string;
  category?: number;
  storyline?: string;
  summary?: string;
  first_release_date?: number;
  total_rating?: number;
  total_rating_count?: number;
  hypes?: number;
  updated_at?: number;
  cover?: { id: number; url: string };
  screenshots?: { id: number; url: string }[];
  artworks?: { id: number; url: string }[];
  franchises?: { id: number; name: string }[];
  franchise?: { id: number; name: string };
  collections?: { id: number; name: string }[];
  videos?: { id: number; video_id: string }[];
  alternative_names?: { id: number; name: string }[];
  genres?: { id: number; name: string }[];
  keywords?: { id: number; name: string }[];
  themes?: { id: number; name: string }[];
  game_modes?: { id: number; name: string }[];
  websites?: { id: number; url: string }[];
  platforms?: number[];
  game_type?: { id: number; type: string };
  involved_companies?: {
    id: number;
    company?: { name: string };
    developer: boolean;
    publisher: boolean;
    porting: boolean;
    supporting: boolean;
  }[];
  release_dates?: {
    id: number;
    date: number | null;
    human: string;
    m: number | null;
    y: number | null;
    platform: number;
    release_region: number;
  }[];
  status?: number;
  version_parent?: number;
  version_title?: string;
  parent_game?: number;
  aggregated_rating?: number;
  aggregated_rating_count?: number;
  rating?: number;
  rating_count?: number;
  url?: string;
  game_engines?: { id: number; name: string }[];
  player_perspectives?: { id: number; name: string }[];
  multiplayer_modes?: {
    platform?: number;
    campaigncoop?: boolean;
    dropin?: boolean;
    lancoop?: boolean;
    offlinecoop?: boolean;
    offlinecoopmax?: number;
    offlinemax?: number;
    onlinecoop?: boolean;
    onlinecoopmax?: number;
    onlinemax?: number;
    splitscreen?: boolean;
    splitscreenonline?: boolean;
  }[];
  age_ratings?: {
    organization?: { name: string };
    rating_category?: { rating: string };
    synopsis?: string;
  }[];
  language_supports?: { language?: { name: string } }[];
  external_games?: {
    uid: string;
    url?: string;
    external_game_source: number;
  }[];
  dlcs?: number[];
  expansions?: number[];
  standalone_expansions?: number[];
  bundles?: number[];
  expanded_games?: number[];
  forks?: number[];
  ports?: number[];
  remakes?: number[];
  remasters?: number[];
  similar_games?: number[];
}

interface IGDBExpandedCharacter {
  id: number;
  name: string;
  slug: string;
  akas?: string[];
  description?: string;
  country_name?: string;
  url?: string;
  checksum?: string;
  updated_at?: number;
  games?: number[];
  mug_shot?: { id: number; url: string };
  character_gender?: { id: number; name: string };
  character_species?: { id: number; name: string };
}
