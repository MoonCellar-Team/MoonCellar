import {
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import {
  fromShardedObjectKey,
  S3_FOLDERS,
  toShardedObjectKey,
  type S3Folder,
} from "../src/shared/s3";

const HELP = `Copy the current key layout into the sharded layout.

Usage: bun scripts/migrate-s3-layout.ts [options]

  --folders=covers,avatars  only these folders (default: all of them)
  --concurrency=16          parallel copy operations (default: 16)
  --limit=100               stop after this many source objects
  --dry-run                 list what would be copied without reading objects
  --check                   compare destination sizes instead of copying
  --fast-skip               list destination keys once per folder and skip them without HEAD
  --stop-on-error           stop after the first failed object
  --help                    print this text

Environment:
  SOURCE_S3_ID, SOURCE_S3_KEY       source credentials, default S3_ID/S3_KEY
  SOURCE_S3_ENDPOINT                source endpoint, default S3_ENDPOINT then
                                    https://sfo3.digitaloceanspaces.com
  SOURCE_S3_BUCKET                  source bucket, default S3_BUCKET then mooncellar
  SOURCE_S3_FORCE_PATH_STYLE        "true" for a path-style source endpoint
  DEST_S3_ID, DEST_S3_KEY           destination credentials (required)
  DEST_S3_ENDPOINT                  destination endpoint (required, e.g. http://rclone-s3:9000)
  DEST_S3_BUCKET                    destination bucket, default mooncellar
  DEST_S3_FORCE_PATH_STYLE          "true" by default, set "false" for virtual-host style
`;

const args = process.argv.slice(2);
const hasFlag = (name: string) => args.includes(`--${name}`);
const optionValue = (name: string) =>
  args.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3);

const fail = (message: string): never => {
  console.error(message);
  process.exit(1);
};

if (hasFlag("help")) {
  console.log(HELP);
  process.exit(0);
}

const sourceId = process.env.SOURCE_S3_ID || process.env.S3_ID;
const sourceKey = process.env.SOURCE_S3_KEY || process.env.S3_KEY;
const missing = [
  ...(sourceId ? [] : ["SOURCE_S3_ID or S3_ID"]),
  ...(sourceKey ? [] : ["SOURCE_S3_KEY or S3_KEY"]),
  ...["DEST_S3_ID", "DEST_S3_KEY", "DEST_S3_ENDPOINT"].filter(
    (name) => !process.env[name]
  ),
];

if (missing.length) {
  fail(`Missing environment variables: ${missing.join(", ")}\n\n${HELP}`);
}

const allFolders = Object.values(S3_FOLDERS);
const requested = optionValue("folders")
  ?.split(",")
  .map((folder) => folder.trim())
  .filter(Boolean);
const unknown = (requested ?? []).filter(
  (folder) => !(allFolders as string[]).includes(folder)
);

if (unknown.length) {
  fail(
    `Unknown folders: ${unknown.join(", ")}. Known: ${allFolders.join(", ")}`
  );
}

const folders = (requested ?? allFolders) as S3Folder[];
const concurrency = Math.max(1, Number(optionValue("concurrency") ?? 16) || 16);
const limit = optionValue("limit") ? Number(optionValue("limit")) : undefined;
const dryRun = hasFlag("dry-run");
const check = hasFlag("check");
const fastSkip = hasFlag("fast-skip");

if (limit !== undefined && (!Number.isInteger(limit) || limit < 1)) {
  fail("--limit must be a positive integer");
}

const sourceBucket =
  process.env.SOURCE_S3_BUCKET || process.env.S3_BUCKET || "mooncellar";
const destBucket = process.env.DEST_S3_BUCKET || "mooncellar";

const source = new S3Client({
  endpoint:
    process.env.SOURCE_S3_ENDPOINT ||
    process.env.S3_ENDPOINT ||
    "https://sfo3.digitaloceanspaces.com",
  region: "us-east-1",
  forcePathStyle: process.env.SOURCE_S3_FORCE_PATH_STYLE === "true",
  credentials: {
    accessKeyId: sourceId,
    secretAccessKey: sourceKey,
  },
  maxAttempts: 3,
});

const dest = new S3Client({
  endpoint: process.env.DEST_S3_ENDPOINT,
  region: "us-east-1",
  forcePathStyle: process.env.DEST_S3_FORCE_PATH_STYLE !== "false",
  credentials: {
    accessKeyId: process.env.DEST_S3_ID,
    secretAccessKey: process.env.DEST_S3_KEY,
  },
  maxAttempts: 3,
});

const isNotFound = (error: unknown) => {
  const value = error as {
    name?: string;
    $metadata?: { httpStatusCode?: number };
  };

  return value?.name === "NotFound" || value?.$metadata?.httpStatusCode === 404;
};

async function listDestination(
  folder: S3Folder
): Promise<Map<string, number | undefined>> {
  const existing = new Map<string, number | undefined>();
  let token: string | undefined;

  do {
    const response = await dest.send(
      new ListObjectsV2Command({
        Bucket: destBucket,
        Prefix: `${folder}/`,
        ContinuationToken: token,
      })
    );

    for (const item of response.Contents ?? []) {
      if (!item.Key) continue;

      const ref = fromShardedObjectKey(item.Key);

      if (ref?.folder === folder) existing.set(ref.key, item.Size);
    }

    token = response.IsTruncated ? response.NextContinuationToken : undefined;
  } while (token);

  return existing;
}

async function runPool<T>(
  items: T[],
  worker: (item: T) => Promise<void>
): Promise<void> {
  let index = 0;
  const workers = Array.from(
    { length: Math.min(concurrency, items.length) },
    async () => {
      while (index < items.length) {
        const current = items[index++];
        await worker(current);
      }
    }
  );
  await Promise.all(workers);
}

interface Totals {
  seen: number;
  copied: number;
  skipped: number;
  missing: number;
  mismatched: number;
  failed: number;
  bytes: number;
}

const totals: Totals = {
  seen: 0,
  copied: 0,
  skipped: 0,
  missing: 0,
  mismatched: 0,
  failed: 0,
  bytes: 0,
};

let remaining = limit;
let sampled = 0;

for (const folder of folders) {
  let token: string | undefined;
  const started = Date.now();
  let folderSeen = 0;

  console.log(
    `\n== ${folder}: ${dryRun ? "dry run" : check ? "check" : "copy"} ${sourceBucket}/${folder}/ -> ${destBucket}/<sharded>`
  );

  const existing =
    fastSkip && !dryRun ? await listDestination(folder) : undefined;

  if (existing) {
    console.log(`   ${folder}: listed ${existing.size} destination object(s)`);
  }

  while (remaining === undefined || remaining > 0) {
    const pageSize = remaining === undefined ? 1000 : Math.min(1000, remaining);
    const response = await source.send(
      new ListObjectsV2Command({
        Bucket: sourceBucket,
        Prefix: `${folder}/`,
        ContinuationToken: token,
        MaxKeys: pageSize,
      })
    );

    const items = response.Contents ?? [];
    remaining = remaining === undefined ? undefined : remaining - items.length;

    await runPool(items, async (item) => {
      if (!item.Key || item.Key === `${folder}/`) return;

      const key = item.Key.slice(folder.length + 1);
      if (!key) return;

      const destKey = toShardedObjectKey(folder, key);
      totals.seen++;
      folderSeen++;

      if (dryRun) {
        if (sampled < 5) {
          console.log(`   ${item.Key} -> ${destKey}`);
          sampled++;
        }
        return;
      }

      try {
        let exists = existing?.has(key) ?? false;
        let destSize = existing?.get(key);

        if (!existing) {
          try {
            const head = await dest.send(
              new HeadObjectCommand({ Bucket: destBucket, Key: destKey })
            );
            exists = true;
            destSize = head.ContentLength;
          } catch (error) {
            if (!isNotFound(error)) throw error;
          }
        }

        if (exists && destSize === item.Size) {
          totals.skipped++;
          return;
        }

        if (check) {
          if (!exists) totals.missing++;
          else totals.mismatched++;
          return;
        }

        const sourceObject = await source.send(
          new GetObjectCommand({ Bucket: sourceBucket, Key: item.Key })
        );
        const body = await sourceObject.Body.transformToByteArray();

        await dest.send(
          new PutObjectCommand({
            Bucket: destBucket,
            Key: destKey,
            Body: body,
            ContentType: sourceObject.ContentType,
            ContentLength: body.byteLength,
          })
        );

        totals.copied++;
        totals.bytes += body.byteLength;
      } catch (error) {
        totals.failed++;
        console.error(`   failed ${item.Key}: ${(error as Error).message}`);
      }

      if (folderSeen % 1000 === 0) {
        console.log(
          `   ${folder}: ${folderSeen} seen, ${totals.copied} copied, ${totals.skipped} skipped, ${totals.failed} failed`
        );
      }
    });

    if (totals.failed > 0 && hasFlag("stop-on-error")) {
      fail(`\nStopped after ${totals.failed} failed object(s).`);
    }

    token = response.IsTruncated ? response.NextContinuationToken : undefined;

    if (dryRun || check) {
      if (!token) break;
      continue;
    }

    if (!token) break;
  }

  console.log(
    `== ${folder}: ${folderSeen} seen in ${((Date.now() - started) / 1000).toFixed(1)}s`
  );
}

const verb = dryRun ? "Dry-ran" : check ? "Checked" : "Copied";
console.log(
  `\n${verb} ${folders.length} folder(s): ${totals.seen} seen, ${totals.copied} copied, ${totals.skipped} skipped, ${totals.bytes} bytes, ${totals.failed} failed`
);

if (check) {
  console.log(
    `Check: ${totals.missing} missing, ${totals.mismatched} size mismatches`
  );
  if (totals.missing || totals.mismatched || totals.failed) process.exit(1);
}

if (totals.failed) process.exit(1);
