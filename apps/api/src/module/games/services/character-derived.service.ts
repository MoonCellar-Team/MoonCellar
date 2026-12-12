import { Injectable, type OnModuleInit } from "@nestjs/common";
import { Cron } from "@nestjs/schedule";
import { InjectModel } from "@nestjs/mongoose";
import { type AnyBulkWriteOperation, type FilterQuery, Model } from "mongoose";
import { PinoLogger } from "nestjs-pino";
import { Character, type CharacterDocument } from "../schemas/character.schema";
import { Game, type GameDocument } from "../schemas/game.schema";
import { runCronExclusive, withDbLock } from "../../../shared/cron-mutex";
import { runInCronLogContext } from "../../../shared/cron-logging";
import {
  CHARACTER_DERIVED_FIELDS_MISSING,
  getAdultGameIds,
  getCharacterDerivedFields,
  markCharacterDerivedFieldsReady,
  persistCharacterDerivedReady,
  readCharacterDerivedReady,
  toCharacterAdultKeys,
} from "../../../shared/character-derived";
import { sleep } from "../../../shared/utils";
import {
  CHARACTER_DERIVED_RECONCILE_CRON,
  CHARACTER_DERIVED_RECONCILE_CRON_OPTIONS,
} from "../constants/character-derived";

const BACKFILL_LOCK = "character-derived-backfill";
const BACKFILL_RETRY_MS = 15_000;
const BACKFILL_ERROR_RETRY_MS = 60_000;
const WRITE_BATCH_SIZE = 500;

export type TCharacterDerivedFieldsResult = {
  scanned: number;
  updated: number;
};

@Injectable()
export class CharacterDerivedService implements OnModuleInit {
  constructor(
    @InjectModel(Character.name)
    private readonly charactersModel: Model<CharacterDocument>,
    @InjectModel(Game.name)
    private readonly gamesModel: Model<GameDocument>,
    private readonly logger: PinoLogger
  ) {
    this.logger.setContext(CharacterDerivedService.name);
  }

  async onModuleInit() {
    await this.restoreReadiness();
    void this.fillMissingFieldsInBackground();
  }

  private async restoreReadiness() {
    try {
      if (await readCharacterDerivedReady(this.charactersModel.db)) {
        markCharacterDerivedFieldsReady();
      }
    } catch (error) {
      this.logger.error(
        { err: error },
        "Could not read the character fields readiness flag"
      );
    }
  }

  private async rememberReadiness() {
    markCharacterDerivedFieldsReady();

    try {
      await persistCharacterDerivedReady(this.charactersModel.db);
    } catch (error) {
      this.logger.error(
        { err: error },
        "Could not store the character fields readiness flag"
      );
    }
  }

  private async fillMissingFieldsInBackground() {
    for (;;) {
      try {
        const lock = await withDbLock(
          this.charactersModel.db,
          BACKFILL_LOCK,
          async () => {
            const result = await this.backfillCharacterDerivedFields();

            await this.rememberReadiness();

            return result;
          }
        );

        if (lock.locked) {
          if (lock.result.updated) {
            this.logger.warn(
              `Filled the stored fields of ${lock.result.updated} characters`
            );
          }

          return;
        }

        const holder = lock.holder;
        const where = holder
          ? `${holder.host}${holder.pid === null ? "" : ` (pid ${holder.pid})`}`
          : "another process";

        this.logger.info(
          `Character fields backfill waits for ${where} to release the lock`
        );
        await sleep(BACKFILL_RETRY_MS);
      } catch (error) {
        this.logger.error({ err: error }, "Character fields backfill failed");
        await sleep(BACKFILL_ERROR_RETRY_MS);
      }
    }
  }

  async backfillCharacterDerivedFields(): Promise<TCharacterDerivedFieldsResult> {
    return this.applyDerivedFields(CHARACTER_DERIVED_FIELDS_MISSING);
  }

  async reconcileCharacterDerivedFields(): Promise<TCharacterDerivedFieldsResult> {
    return this.applyDerivedFields({});
  }

  private async applyDerivedFields(
    filter: FilterQuery<CharacterDocument>
  ): Promise<TCharacterDerivedFieldsResult> {
    const adultKeys = toCharacterAdultKeys(
      await getAdultGameIds(this.gamesModel)
    );
    const cursor = this.charactersModel
      .find(filter)
      .select("_id name slug gameIds isListed isAdult")
      .lean()
      .cursor();
    let ops: AnyBulkWriteOperation<CharacterDocument>[] = [];
    let scanned = 0;
    let updated = 0;

    const flush = async () => {
      if (!ops.length) return;

      await this.charactersModel.bulkWrite(ops);
      updated += ops.length;
      ops = [];
    };

    for await (const character of cursor) {
      scanned++;

      const fields = getCharacterDerivedFields(character, adultKeys);

      if (
        character.isListed === fields.isListed &&
        character.isAdult === fields.isAdult
      ) {
        continue;
      }

      ops.push({
        updateOne: {
          filter: { _id: character._id },
          update: { $set: fields },
        },
      });

      if (ops.length >= WRITE_BATCH_SIZE) await flush();
    }

    await flush();

    return { scanned, updated };
  }

  @Cron(
    CHARACTER_DERIVED_RECONCILE_CRON,
    CHARACTER_DERIVED_RECONCILE_CRON_OPTIONS
  )
  async reconcileCron() {
    return runCronExclusive(() =>
      runInCronLogContext(this.logger, "character-derived", async () => {
        const lock = await withDbLock(
          this.charactersModel.db,
          "character-derived-reconcile",
          () => this.reconcileCharacterDerivedFields()
        );

        if (!lock.locked) {
          this.logger.info(
            "Character derived fields reconcile is already running"
          );
          return { scanned: 0, updated: 0 };
        }

        if (lock.result.updated) {
          this.logger.warn(
            `Recomputed the stored fields of ${lock.result.updated} characters`
          );
        }

        return lock.result;
      })
    );
  }
}
