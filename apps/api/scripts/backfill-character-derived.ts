import mongoose from "mongoose";
import { config } from "dotenv";
import { ADULT_THEME_NAME } from "@mooncellar/schemas";
import {
  getCharacterDerivedFields,
  toCharacterAdultKeys,
} from "../src/shared/character-derived";

config();

const APPLY = process.argv.includes("--apply");
const WRITE_BATCH_SIZE = 500;

type TCharacterRow = {
  _id: mongoose.Types.ObjectId;
  name?: unknown;
  slug?: unknown;
  gameIds?: unknown;
  isListed?: unknown;
  isAdult?: unknown;
};

const run = async () => {
  await mongoose.connect(process.env.MONGO_CONNECTION_STRING, {
    dbName: "games",
    autoIndex: false,
  });

  const games = mongoose.connection.collection("games");
  const characters = mongoose.connection.collection<TCharacterRow>("characters");
  const adultGameIds = (await games.distinct("_id", {
    themes: ADULT_THEME_NAME,
  })) as mongoose.Types.ObjectId[];
  const adultKeys = toCharacterAdultKeys(adultGameIds);

  console.log(`adult games: ${adultGameIds.length}`);

  let scanned = 0;
  let missing = 0;
  let stale = 0;
  const ops: Parameters<typeof characters.bulkWrite>[0] = [];
  const cursor = characters
    .find({}, { projection: { name: 1, slug: 1, gameIds: 1, isListed: 1, isAdult: 1 } })
    .batchSize(WRITE_BATCH_SIZE * 10);

  const flush = async () => {
    if (!ops.length) return;

    await characters.bulkWrite(ops);
    ops.length = 0;
  };

  for await (const character of cursor) {
    scanned++;

    const fields = getCharacterDerivedFields(character, adultKeys);
    const isMissing =
      character.isListed === undefined || character.isAdult === undefined;

    if (isMissing) missing++;

    if (
      character.isListed === fields.isListed &&
      character.isAdult === fields.isAdult
    ) {
      continue;
    }

    if (!isMissing) stale++;

    if (!APPLY) continue;

    ops.push({
      updateOne: {
        filter: { _id: character._id },
        update: { $set: fields },
      },
    });

    if (ops.length >= WRITE_BATCH_SIZE) await flush();
  }

  await flush();

  console.log(`characters scanned: ${scanned}`);
  console.log(`characters without stored fields: ${missing}`);
  console.log(`characters whose stored fields are stale: ${stale}`);

  if (!APPLY) console.log("Dry run, pass --apply to write");

  await mongoose.disconnect();
};

run().catch(async (err) => {
  console.error(err);
  await mongoose.disconnect();
  process.exit(1);
});
