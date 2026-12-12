import mongoose from "mongoose";
import { config } from "dotenv";
import { writeFile } from "node:fs/promises";
import type { IHltbField } from "@mooncellar/schemas";
import { isImplausibleHltbLink } from "../src/module/games/utils/hltb.utils";

config();

const APPLY = process.argv.includes("--apply");
const arg = (name: string): string => {
  const index = process.argv.indexOf(name);

  return index === -1 ? "" : (process.argv[index + 1] ?? "");
};
const LIMIT = Number(arg("--limit")) || 0;
const SLUG = arg("--slug");
const BACKUP = arg("--backup");
const WRITE_BATCH = 500;

type TLinkedGame = {
  _id: mongoose.Types.ObjectId;
  name: string;
  slug?: string;
  hltb?: IHltbField | null;
  release_dates?: { year?: number | null; human?: string; platformId?: string }[] | null;
  first_release?: number | null;
  platformIds?: mongoose.Types.ObjectId[] | null;
};

const formatRow = (game: TLinkedGame, platformNames: Map<string, string>): string =>
  [
    game.slug ?? String(game._id),
    game.name,
    `#${game.hltb?.hltbId}`,
    `"${game.hltb?.sourceName ?? "?"}"`,
    game.hltb?.releaseYear ?? "?",
    game.hltb?.similarity ?? "?",
    (game.hltb?.platforms ?? []).join("/") || "no platforms",
    `vs ${describePlatforms(game, platformNames)}`,
  ].join(" | ");

const gamePlatformNames = (
  game: TLinkedGame,
  platformNames: Map<string, string>
): string[] => [
  ...new Set(
    [
      ...(game.platformIds ?? []).map((id) => platformNames.get(String(id))),
      ...(game.release_dates ?? []).map((release) =>
        release?.platformId ? platformNames.get(String(release.platformId)) : undefined
      ),
    ].filter((name): name is string => !!name)
  ),
];

const describePlatforms = (
  game: TLinkedGame,
  platformNames: Map<string, string>
): string => gamePlatformNames(game, platformNames).join("/") || "no platforms";

const describeGame = (game: TLinkedGame): string =>
  (game.release_dates ?? [])
    .map((release) => release?.human ?? (release?.year || "TBD"))
    .join(", ") || "no release dates";

async function main() {
  if (!process.env.MONGO_CONNECTION_STRING) {
    throw new Error("MONGO_CONNECTION_STRING is not set");
  }

  await mongoose.connect(process.env.MONGO_CONNECTION_STRING, {
    dbName: "games",
    autoIndex: false,
  });

  const games = mongoose.connection.db!.collection("games");
  const platformNames = new Map(
    (
      await mongoose.connection.db!
        .collection("platforms")
        .find({}, { projection: { name: 1 } })
        .toArray()
    ).map((platform) => [String(platform._id), String(platform.name)])
  );
  const filter = {
    "hltb.hltbId": { $exists: true },
    ...(SLUG ? { slug: SLUG } : {}),
  };

  console.log(
    `${APPLY ? "APPLY" : "DRY RUN"}: HLTB links the matcher would no longer link to a game with TBD dates, ${SLUG ? `slug "${SLUG}"` : "the whole catalogue"}`
  );

  const stale: TLinkedGame[] = [];
  const cursor = games
    .find(filter, {
      projection: {
        name: 1,
        slug: 1,
        hltb: 1,
        release_dates: 1,
        first_release: 1,
        platformIds: 1,
      },
    })
    .limit(LIMIT);

  for await (const doc of cursor) {
    const game = doc as unknown as TLinkedGame;

    if (isImplausibleHltbLink(game, game.hltb, platformNames)) {
      stale.push(game);
    }
  }

  if (!stale.length) {
    console.log("No stale link found.");

    await mongoose.disconnect();
    return;
  }

  for (const game of stale.slice(0, 100)) {
    console.log(
      `  ${formatRow(game, platformNames)} — game: ${describeGame(game)}`
    );
  }
  if (stale.length > 100) {
    console.log(`  … and ${stale.length - 100} more`);
  }

  console.log(`${stale.length} stale link(s).`);

  if (BACKUP) {
    await writeFile(
      BACKUP,
      JSON.stringify(
        stale.map((game) => ({
          _id: String(game._id),
          slug: game.slug ?? null,
          name: game.name,
          hltb: game.hltb ?? null,
          release_dates: game.release_dates ?? null,
          first_release: game.first_release ?? null,
          platformIds: (game.platformIds ?? []).map(String),
        })),
        null,
        2
      )
    );
    console.log(`Backup written to ${BACKUP}.`);
  }

  if (!APPLY) {
    console.log("Re-run with --apply to unset them.");

    await mongoose.disconnect();
    return;
  }

  let cleared = 0;
  for (let start = 0; start < stale.length; start += WRITE_BATCH) {
    const batch = stale.slice(start, start + WRITE_BATCH);
    const result = await games.bulkWrite(
      batch.map((game) => ({
        updateOne: {
          filter: {
            _id: game._id,
            "hltb.hltbId": game.hltb!.hltbId,
          },
          update: { $unset: { hltb: "" } },
        },
      }))
    );

    cleared += result.modifiedCount;
  }

  console.log(`Cleared ${cleared} link(s).`);

  await mongoose.disconnect();
}

main().catch(async (error) => {
  console.error(error);
  await mongoose.disconnect().catch(() => undefined);
  process.exit(1);
});
