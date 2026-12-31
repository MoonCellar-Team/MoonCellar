import mongoose from "mongoose";
import { config } from "dotenv";
import {
  getS3CdnUrl,
  getS3LegacyOrigins,
  parseS3ImageUrl,
  toShardedObjectKey,
} from "../src/shared/s3";

config();

const HELP = `Rewrite stored storage URLs to the sharded layout.

Usage: bun scripts/migrate-s3-urls.ts [options]

  --apply            write changes (default: dry run)
  --to=<origin>      target CDN origin, default S3_CDN_URL
  --from=<origins>   comma-separated old origins to recognize, added to S3_LEGACY_CDN_URLS
  --db=<name>        target MongoDB database name, default MONGO_DB_NAME or "games"
  --layout=legacy    write the old folder/key URL layout instead of the sharded one
  --help             print this text

Environment:
  MONGO_CONNECTION_STRING  database connection (same as the API)
  MONGO_DB_NAME            database name, default "games"
  S3_CDN_URL               the CDN origin stored URLs are built from
  S3_LEGACY_CDN_URLS       extra old CDN origins, comma-separated
`;

const args = process.argv.slice(2);
const hasFlag = (name: string) => args.includes(`--${name}`);
const optionValue = (name: string) =>
  args.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3);

if (hasFlag("help")) {
  console.log(HELP);
  process.exit(0);
}

const suppliedFrom = optionValue("from");
if (suppliedFrom) {
  process.env.S3_LEGACY_CDN_URLS = [
    process.env.S3_LEGACY_CDN_URLS,
    ...suppliedFrom.split(","),
  ]
    .map((value) => value?.trim())
    .filter(Boolean)
    .join(",");
}

const APPLY = hasFlag("apply");
const BATCH_SIZE = 1000;
const targetCdn = (optionValue("to") || getS3CdnUrl()).replace(/\/+$/, "");
const legacyLayout = optionValue("layout") === "legacy";
const dbName = optionValue("db") || process.env.MONGO_DB_NAME || "games";

const TARGETS = [
  {
    collection: "games",
    fields: [
      "cover",
      "screenshots",
      "artworks",
      "backgroundImage",
      "bannerImage",
    ],
  },
  { collection: "characters", fields: ["mugShot"] },
  { collection: "users", fields: ["avatar", "background"] },
  { collection: "gamecomments", fields: ["body"] },
  { collection: "playthroughs", fields: ["comment"] },
  { collection: "userlogs", fields: ["text"] },
  { collection: "generatedimages", fields: ["url"] },
  { collection: "articles", fields: ["image", "content"] },
];

const URL_PATTERN = /https?:\/\/[^\s"'<>)\\]+/g;

const escapeRegex = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const sourceHosts = new Set<string>(["regru\\.cloud"]);

for (const origin of [
  ...getS3LegacyOrigins(),
  ...(getS3CdnUrl() === targetCdn ? [] : [getS3CdnUrl()]),
]) {
  let hostname: string | undefined;

  try {
    hostname = new URL(origin).hostname;
  } catch {
    hostname = undefined;
  }

  if (hostname) sourceHosts.add(escapeRegex(hostname));
}

const sourceHostPattern = [...sourceHosts].join("|");

const rewrite = (value: string) =>
  value.replace(URL_PATTERN, (url) => {
    const ref = parseS3ImageUrl(url);

    if (!ref) return url;

    return legacyLayout
      ? `${targetCdn}/${ref.folder}/${ref.key}`
      : `${targetCdn}/${toShardedObjectKey(ref.folder, ref.key)}`;
  });

const rewriteValue = (value: unknown): unknown => {
  if (typeof value === "string") return rewrite(value);
  if (Array.isArray(value)) return value.map(rewriteValue);
  return value;
};

const firstUrl = (value: unknown): string | undefined => {
  const values = Array.isArray(value) ? value : [value];

  for (const item of values) {
    if (typeof item !== "string") continue;

    const match = item.match(URL_PATTERN);
    if (match) return match[0];
  }

  return undefined;
};

async function main() {
  await mongoose.connect(process.env.MONGO_CONNECTION_STRING!, {
    dbName,
  });

  const db = mongoose.connection.db!;

  console.log(
    `${APPLY ? "APPLY" : "DRY RUN"} (${dbName}): storage URLs -> ${targetCdn}/<${legacyLayout ? "legacy" : "sharded"}>`
  );

  for (const { collection, fields } of TARGETS) {
    const filter = {
      $or: fields.map((field) => ({
        [field]: { $regex: sourceHostPattern },
      })),
    };
    const cursor = db
      .collection(collection)
      .find(filter, {
        projection: Object.fromEntries(fields.map((field) => [field, 1])),
      })
      .batchSize(BATCH_SIZE);

    let matched = 0;
    let changed = 0;
    const fieldCounts: Record<string, number> = {};
    const samples: string[] = [];
    let ops: mongoose.mongo.AnyBulkWriteOperation[] = [];

    for await (const doc of cursor) {
      matched++;
      const set: Record<string, unknown> = {};

      for (const field of fields) {
        const before = doc[field];
        if (before === undefined || before === null) continue;

        const after = rewriteValue(before);
        if (JSON.stringify(after) === JSON.stringify(before)) continue;

        set[field] = after;
        fieldCounts[field] = (fieldCounts[field] ?? 0) + 1;

        if (samples.length < 2) {
          const url = firstUrl(before);
          if (url) {
            samples.push(`${field}: ${url}\n      -> ${rewrite(url)}`);
          }
        }
      }

      if (!Object.keys(set).length) continue;

      changed++;

      if (APPLY) {
        ops.push({
          updateOne: { filter: { _id: doc._id }, update: { $set: set } },
        });

        if (ops.length >= BATCH_SIZE) {
          await db.collection(collection).bulkWrite(ops, { ordered: false });
          ops = [];
        }
      }
    }

    if (APPLY && ops.length) {
      await db.collection(collection).bulkWrite(ops, { ordered: false });
    }

    console.log(
      `\n== ${collection}: ${matched} matched, ${changed} ${APPLY ? "updated" : "would change"}`
    );
    for (const [field, count] of Object.entries(fieldCounts)) {
      console.log(`   ${field}: ${count}`);
    }
    for (const sample of samples) console.log(`   ${sample}`);
  }

  await mongoose.disconnect();
}

main().catch(async (error) => {
  console.error(error);
  await mongoose.disconnect();
  process.exit(1);
});
