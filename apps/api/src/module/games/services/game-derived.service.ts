import { Injectable, type OnModuleInit } from "@nestjs/common";
import { Cron } from "@nestjs/schedule";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { PinoLogger } from "nestjs-pino";
import { Game, type GameDocument } from "../schemas/game.schema";
import { runCronExclusive, withDbLock } from "../../../shared/cron-mutex";
import { runInCronLogContext } from "../../../shared/cron-logging";
import {
  GAME_DERIVED_FIELDS_MISMATCHED,
  GAME_DERIVED_FIELDS_MISSING,
  GAME_DERIVED_FIELDS_STAGE,
} from "../../../shared/game-derived";
import {
  GAME_DERIVED_RECONCILE_CRON,
  GAME_DERIVED_RECONCILE_CRON_OPTIONS,
} from "../constants/game-derived";

export type TGameDerivedFieldsResult = {
  mismatched: number;
  updated: number;
};

@Injectable()
export class GameDerivedService implements OnModuleInit {
  constructor(
    @InjectModel(Game.name)
    private readonly gamesModel: Model<GameDocument>,
    private readonly logger: PinoLogger
  ) {
    this.logger.setContext(GameDerivedService.name);
  }

  async onModuleInit() {
    try {
      const result = await this.backfillGameDerivedFields();

      if (result.updated) {
        this.logger.warn(
          `Filled the stored fields of ${result.updated} games`
        );
      }
    } catch (error) {
      this.logger.error({ err: error }, "Game fields backfill failed");
    }
  }

  async backfillGameDerivedFields(): Promise<TGameDerivedFieldsResult> {
    const result = await this.gamesModel.updateMany(GAME_DERIVED_FIELDS_MISSING, [
      GAME_DERIVED_FIELDS_STAGE,
    ]);

    return { mismatched: result.matchedCount, updated: result.modifiedCount };
  }

  async reconcileGameDerivedFields(): Promise<TGameDerivedFieldsResult> {
    const mismatched = await this.gamesModel.countDocuments(
      GAME_DERIVED_FIELDS_MISMATCHED
    );

    if (!mismatched) return { mismatched: 0, updated: 0 };

    await this.gamesModel
      .aggregate([
        { $match: GAME_DERIVED_FIELDS_MISMATCHED },
        GAME_DERIVED_FIELDS_STAGE,
        {
          $merge: {
            into: this.gamesModel.collection.collectionName,
            on: "_id",
            whenMatched: "merge",
            whenNotMatched: "discard",
          },
        },
      ])
      .exec();

    return { mismatched, updated: mismatched };
  }

  @Cron(GAME_DERIVED_RECONCILE_CRON, GAME_DERIVED_RECONCILE_CRON_OPTIONS)
  async reconcileCron() {
    return runCronExclusive(() =>
      runInCronLogContext(this.logger, "game-derived", async () => {
        const lock = await withDbLock(
          this.gamesModel.db,
          "game-derived-reconcile",
          () => this.reconcileGameDerivedFields()
        );

        if (!lock.locked) {
          this.logger.info("Game derived fields reconcile is already running");
          return { mismatched: 0, updated: 0 };
        }

        if (lock.result.updated) {
          this.logger.warn(
            `Recomputed the stored fields of ${lock.result.updated} games`
          );
        }

        return lock.result;
      })
    );
  }
}
