import { Injectable, NotFoundException } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import type {
  IPresenceHeartbeatRequest,
  IPresenceNowPlaying,
  IPresenceResponse,
} from "@mooncellar/schemas";
import mongoose, { Model } from "mongoose";
import { Game } from "../games/schemas/game.schema";

export const PRESENCE_TTL_MS = 120_000;

interface PresenceRecord {
  entry: IPresenceNowPlaying;
  expiresAt: number;
}

@Injectable()
export class PresenceService {
  private readonly store = new Map<string, PresenceRecord>();

  constructor(
    @InjectModel(Game.name) private readonly gameModel: Model<Game>
  ) {}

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

    this.pruneExpired(now);

    const gameId = String(game._id);
    const nowIso = new Date(now).toISOString();
    const existing = this.get(userId, now);
    const startedAt =
      existing && existing.gameId === gameId ? existing.startedAt : nowIso;

    const entry: IPresenceNowPlaying = {
      gameId,
      gameSlug: game.slug,
      gameName: game.name,
      gameCover: game.cover ?? null,
      startedAt,
      updatedAt: nowIso,
      ...(dto.client ? { client: dto.client } : {}),
    };

    this.store.set(userId, {
      entry,
      expiresAt: now + PRESENCE_TTL_MS,
    });

    return { nowPlaying: entry };
  }

  clear(userId: string): void {
    this.store.delete(userId);
  }

  get(userId: string, now = Date.now()): IPresenceNowPlaying | null {
    const record = this.store.get(userId);
    if (!record) return null;
    if (record.expiresAt <= now) {
      this.store.delete(userId);
      return null;
    }
    return record.entry;
  }

  private pruneExpired(now: number): void {
    for (const [key, record] of this.store) {
      if (record.expiresAt <= now) {
        this.store.delete(key);
      }
    }
  }

  private async resolveGame(
    dto: IPresenceHeartbeatRequest
  ): Promise<{
    _id: mongoose.Types.ObjectId;
    slug: string;
    name: string;
    cover?: string | null;
  } | null> {
    if (dto.gameId && mongoose.Types.ObjectId.isValid(dto.gameId)) {
      return this.gameModel
        .findById(dto.gameId)
        .select("_id slug name cover")
        .lean<{
          _id: mongoose.Types.ObjectId;
          slug: string;
          name: string;
          cover?: string | null;
        }>()
        .exec();
    }

    if (dto.slug) {
      return this.gameModel
        .findOne({ slug: dto.slug })
        .select("_id slug name cover")
        .lean<{
          _id: mongoose.Types.ObjectId;
          slug: string;
          name: string;
          cover?: string | null;
        }>()
        .exec();
    }

    return null;
  }
}
