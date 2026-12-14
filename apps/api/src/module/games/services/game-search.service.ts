import { Injectable, type OnModuleInit } from "@nestjs/common";
import { Cron } from "@nestjs/schedule";
import { InjectModel } from "@nestjs/mongoose";
import mongoose, { Model } from "mongoose";
import { PinoLogger } from "nestjs-pino";
import * as fuzzysort from "fuzzysort";
import { Game, type GameDocument } from "../schemas/game.schema";
import {
  GameSearchName,
  type GameSearchNameDocument,
} from "../schemas/game-search-name.schema";
import { runCronExclusive, withDbLock } from "../../../shared/cron-mutex";
import { runInCronLogContext } from "../../../shared/cron-logging";
import { normalizeSearchText } from "../../../shared/utils";
import {
  SEARCH_RELEVANCE_FALLBACK_TIER,
  compactSearchText,
  getSearchFuzzyGrams,
  getSearchNames,
  getSearchRelevanceTier,
  getSearchSuffixes,
} from "../utils/game-search.utils";
import {
  GAME_SEARCH_FUZZY_GRAM_LIMIT,
  GAME_SEARCH_INDEX_VERSION,
  GAME_SEARCH_ORPHANS_LIMIT,
  GAME_SEARCH_RECONCILE_CRON,
  GAME_SEARCH_RECONCILE_CRON_OPTIONS,
  GAME_SEARCH_RESULT_LIMIT,
  GAME_SEARCH_SCORE_THRESHOLD,
  GAME_SEARCH_SYNC_BATCH_SIZE,
  GAME_SEARCH_SYNC_LOCK,
} from "../constants/game-search";

export type TGameSearchMatch = {
  _id: mongoose.Types.ObjectId;
  tier: number;
};

type TGameSearchRow = {
  gameId: mongoose.Types.ObjectId;
  names: string[];
};

export type TGameSearchSource = {
  _id: mongoose.Types.ObjectId;
  name: string;
  alternative_names?: string[] | null;
  updatedAt?: string;
};

export type TGameSearchSyncResult = {
  indexed: number;
  removed: number;
};

const SEARCH_ROW_PROJECTION = { _id: 0, gameId: 1, names: 1 } as const;

const getSuffixFilter = (value: string) => ({
  $elemMatch: {
    $gte: value,
    $lt: `${value}\u{10FFFF}`,
  },
});

@Injectable()
export class GameSearchService implements OnModuleInit {
  constructor(
    @InjectModel(Game.name)
    private readonly games: Model<GameDocument>,
    @InjectModel(GameSearchName.name)
    private readonly searchNames: Model<GameSearchNameDocument>,
    private readonly logger: PinoLogger
  ) {
    this.logger.setContext(GameSearchService.name);
  }

  onModuleInit() {
    void this.syncOutdatedIndex();
  }

  async search(rawQuery: string): Promise<TGameSearchMatch[]> {
    const query = normalizeSearchText(rawQuery);

    if (!query) return [];

    const lookupQuery = compactSearchText(query);
    const matches = new Map<string, TGameSearchMatch>();
    const rows = await this.findRows(lookupQuery, GAME_SEARCH_RESULT_LIMIT);

    this.addMatches(matches, query, rows, false);

    const grams = getSearchFuzzyGrams(lookupQuery);

    if (grams.length) {
      const fuzzyRows = (
        await Promise.all(
          grams.map((gram) => this.findRows(gram, GAME_SEARCH_FUZZY_GRAM_LIMIT))
        )
      ).flat();

      this.addMatches(matches, query, fuzzyRows, true);
    }

    return [...matches.values()]
      .sort((left, right) => left.tier - right.tier)
      .slice(0, GAME_SEARCH_RESULT_LIMIT);
  }

  async searchInGames(
    rawQuery: string,
    gameIds: (string | mongoose.Types.ObjectId)[]
  ): Promise<TGameSearchMatch[]> {
    const query = normalizeSearchText(rawQuery);

    if (!query || !gameIds.length) return [];

    const rows = await this.searchNames
      .find({
        gameId: {
          $in: gameIds.map((gameId) => new mongoose.Types.ObjectId(gameId)),
        },
      })
      .select(SEARCH_ROW_PROJECTION)
      .lean<TGameSearchRow[]>()
      .exec();

    const matches = new Map<string, TGameSearchMatch>();

    this.addMatches(matches, query, rows, true);

    return [...matches.values()].sort((left, right) => left.tier - right.tier);
  }

  async indexGame(game: TGameSearchSource) {
    const names = getSearchNames(game);

    try {
      await this.searchNames.updateOne(
        { gameId: game._id },
        {
          $set: {
            names,
            suffixes: getSearchSuffixes(names),
            indexedAt: game.updatedAt ?? null,
            indexVersion: GAME_SEARCH_INDEX_VERSION,
          },
        },
        { upsert: true }
      );
    } catch (err) {
      this.logger.error(
        { err, gameId: game._id.toString() },
        "Failed to index the game for search"
      );
    }
  }

  async removeGame(gameId: mongoose.Types.ObjectId) {
    try {
      await this.searchNames.deleteOne({ gameId });
    } catch (err) {
      this.logger.error(
        { err, gameId: gameId.toString() },
        "Failed to remove the game from the search index"
      );
    }
  }

  @Cron(GAME_SEARCH_RECONCILE_CRON, GAME_SEARCH_RECONCILE_CRON_OPTIONS)
  async reconcileCron() {
    return runCronExclusive(() =>
      runInCronLogContext(this.logger, "game-search", async () => {
        const lock = await withDbLock(
          this.searchNames.db,
          GAME_SEARCH_SYNC_LOCK,
          () => this.syncAll()
        );

        if (!lock.locked) {
          this.logger.info("Game search reconcile is already running");

          return { indexed: 0, removed: 0 };
        }

        if (lock.result.indexed || lock.result.removed) {
          this.logger.warn(
            `Indexed ${lock.result.indexed} games for search, removed ${lock.result.removed} stale rows`
          );
        }

        return lock.result;
      })
    );
  }

  private async syncOutdatedIndex() {
    try {
      const count = await this.searchNames.estimatedDocumentCount();

      if (
        count &&
        !(await this.searchNames.exists({
          indexVersion: { $ne: GAME_SEARCH_INDEX_VERSION },
        }))
      ) {
        return;
      }

      const lock = await withDbLock(
        this.searchNames.db,
        GAME_SEARCH_SYNC_LOCK,
        () => this.syncAll()
      );

      if (lock.locked && lock.result.indexed) {
        this.logger.warn(`Indexed ${lock.result.indexed} games for search`);
      }
    } catch (err) {
      this.logger.error({ err }, "Failed to build the game search index");
    }
  }

  async syncAll(): Promise<TGameSearchSyncResult> {
    let indexed = 0;
    let lastId: mongoose.Types.ObjectId | null = null;

    for (;;) {
      const games = await this.games
        .find(lastId ? { _id: { $gt: lastId } } : {})
        .select("_id name alternative_names updatedAt")
        .sort({ _id: 1 })
        .limit(GAME_SEARCH_SYNC_BATCH_SIZE)
        .lean<TGameSearchSource[]>()
        .exec();

      if (!games.length) break;

      lastId = games[games.length - 1]._id;

      const stored = await this.searchNames
        .find({ gameId: { $in: games.map((game) => game._id) } })
        .select("gameId indexedAt indexVersion")
        .lean<
          {
            gameId: mongoose.Types.ObjectId;
            indexedAt?: string | null;
            indexVersion?: number;
          }[]
        >()
        .exec();
      const storedRows = new Map(
        stored.map((row) => [row.gameId.toString(), row])
      );
      const operations = games
        .filter((game) => {
          const row = storedRows.get(game._id.toString());

          return (
            row?.indexedAt !== (game.updatedAt ?? null) ||
            (row?.indexVersion ?? 0) !== GAME_SEARCH_INDEX_VERSION
          );
        })
        .map((game) => {
          const names = getSearchNames(game);

          return {
            updateOne: {
              filter: { gameId: game._id },
              update: {
                $set: {
                  names,
                  suffixes: getSearchSuffixes(names),
                  indexedAt: game.updatedAt ?? null,
                  indexVersion: GAME_SEARCH_INDEX_VERSION,
                },
              },
              upsert: true,
            },
          };
        });

      if (operations.length) {
        await this.searchNames.bulkWrite(operations, { ordered: false });
        indexed += operations.length;
      }
    }

    const removed = await this.removeOrphans();

    return { indexed, removed };
  }

  private async removeOrphans() {
    const [rowsCount, gamesCount] = await Promise.all([
      this.searchNames.estimatedDocumentCount(),
      this.games.estimatedDocumentCount(),
    ]);

    if (rowsCount <= gamesCount) return 0;

    const orphans = await this.searchNames
      .aggregate<{ _id: mongoose.Types.ObjectId }>([
        {
          $lookup: {
            from: this.games.collection.collectionName,
            localField: "gameId",
            foreignField: "_id",
            as: "game",
          },
        },
        { $match: { game: { $size: 0 } } },
        { $project: { _id: 1 } },
        { $limit: GAME_SEARCH_ORPHANS_LIMIT },
      ])
      .allowDiskUse(true)
      .exec();

    if (!orphans.length) return 0;

    const result = await this.searchNames.deleteMany({
      _id: { $in: orphans.map((orphan) => orphan._id) },
    });

    return result.deletedCount;
  }

  private findRows(value: string, limit: number) {
    return this.searchNames
      .find({ suffixes: getSuffixFilter(value) })
      .select(SEARCH_ROW_PROJECTION)
      .limit(limit)
      .lean<TGameSearchRow[]>()
      .exec();
  }

  private addMatches(
    matches: Map<string, TGameSearchMatch>,
    query: string,
    rows: TGameSearchRow[],
    isFuzzy: boolean
  ) {
    for (const row of rows) {
      const tier = isFuzzy
        ? this.getFuzzyTier(query, row.names)
        : this.getBestTier(query, row.names);

      if (tier === null) continue;

      const id = row.gameId.toString();
      const current = matches.get(id);

      if (!current || current.tier > tier) {
        matches.set(id, { _id: row.gameId, tier });
      }
    }
  }

  private getBestTier(query: string, names: string[]) {
    return names.reduce(
      (best, name) => Math.min(best, getSearchRelevanceTier(query, name)),
      SEARCH_RELEVANCE_FALLBACK_TIER
    );
  }

  private getFuzzyTier(query: string, names: string[]) {
    const score = names.reduce(
      (best, name) => Math.max(best, fuzzysort.single(query, name)?.score ?? 0),
      0
    );

    if (score < GAME_SEARCH_SCORE_THRESHOLD) return null;

    return this.getBestTier(query, names);
  }
}
