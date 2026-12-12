import mongoose from "mongoose";
import { config } from "dotenv";
import {
  GAME_DERIVED_FIELDS_MISMATCHED,
  GAME_DERIVED_FIELDS_MISSING,
  GAME_DERIVED_FIELDS_STAGE,
} from "../src/shared/game-derived";

config();

const APPLY = process.argv.includes("--apply");

const run = async () => {
  await mongoose.connect(process.env.MONGO_CONNECTION_STRING, {
    dbName: "games",
    autoIndex: false,
  });

  const games = mongoose.connection.collection("games");

  const missing = await games.countDocuments(GAME_DERIVED_FIELDS_MISSING);
  const mismatched = await games.countDocuments(
    GAME_DERIVED_FIELDS_MISMATCHED
  );

  console.log(`games without stored fields: ${missing}`);
  console.log(`games whose stored fields are stale: ${mismatched}`);

  if (!APPLY) {
    console.log("Dry run, pass --apply to write");
    await mongoose.disconnect();
    return;
  }

  if (missing) {
    const filled = await games.updateMany(GAME_DERIVED_FIELDS_MISSING, [
      GAME_DERIVED_FIELDS_STAGE,
    ]);

    console.log(
      `Filled ${filled.modifiedCount} of ${filled.matchedCount} game(s)`
    );
  }

  const stale = await games.countDocuments(GAME_DERIVED_FIELDS_MISMATCHED);

  if (stale) {
    await games
      .aggregate([
        { $match: GAME_DERIVED_FIELDS_MISMATCHED },
        GAME_DERIVED_FIELDS_STAGE,
        {
          $merge: {
            into: "games",
            on: "_id",
            whenMatched: "merge",
            whenNotMatched: "discard",
          },
        },
      ])
      .toArray();

    console.log(`Recomputed ${stale} game(s)`);
  }

  console.log(
    `games left without stored fields: ${await games.countDocuments(
      GAME_DERIVED_FIELDS_MISSING
    )}, stale: ${await games.countDocuments(GAME_DERIVED_FIELDS_MISMATCHED)}`
  );

  await mongoose.disconnect();
};

run().catch(async (err) => {
  console.error(err);
  await mongoose.disconnect();
  process.exit(1);
});
