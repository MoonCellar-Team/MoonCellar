import { createHash } from "node:crypto";
import { type S3ClientConfig } from "@aws-sdk/client-s3";

export const S3_FOLDERS = {
  covers: "covers",
  screenshots: "screenshots",
  artworks: "artworks",
  characters: "characters",
  avatars: "avatars",
  backgrounds: "backgrounds",
  comments: "comments",
  common: "common",
  generated: "generated",
  plans: "plans",
} as const;

export type S3Folder = (typeof S3_FOLDERS)[keyof typeof S3_FOLDERS];

export const LEGACY_BUCKET_PREFIX = "mooncellar-";

const DEFAULT_ENDPOINT = "https://sfo3.digitaloceanspaces.com";
const DEFAULT_BUCKET = "mooncellar";
const DEFAULT_CDN_URL = "https://mooncellar.sfo3.cdn.digitaloceanspaces.com";
const DEFAULT_SPACES_ORIGIN = "https://mooncellar.sfo3.digitaloceanspaces.com";
const SPACES_SIGNING_REGION = "us-east-1";

export const getS3Endpoint = () => process.env.S3_ENDPOINT || DEFAULT_ENDPOINT;

export const getS3Bucket = () => process.env.S3_BUCKET || DEFAULT_BUCKET;

export const getS3CdnUrl = () =>
  (process.env.S3_CDN_URL || DEFAULT_CDN_URL).replace(/\/+$/, "");

export const isS3ShardedLayout = () => process.env.S3_SHARDED_LAYOUT === "true";

export const shouldUseS3PathStyle = () =>
  process.env.S3_FORCE_PATH_STYLE === "true";

export const shouldSkipS3Acl = () => process.env.S3_SKIP_ACL === "true";

export const getS3PublicRcUrl = () =>
  process.env.S3_PUBLIC_RC_URL?.trim().replace(/\/+$/, "") || undefined;

export const getS3Config = (): S3ClientConfig => ({
  endpoint: getS3Endpoint(),
  region: SPACES_SIGNING_REGION,
  forcePathStyle: shouldUseS3PathStyle(),
  credentials: {
    accessKeyId: process.env.S3_ID,
    secretAccessKey: process.env.S3_KEY,
  },
});

export const resolveS3Folder = (name?: string): S3Folder | undefined => {
  if (!name) return undefined;

  const candidate = name.startsWith(LEGACY_BUCKET_PREFIX)
    ? name.slice(LEGACY_BUCKET_PREFIX.length)
    : name;

  return (Object.values(S3_FOLDERS) as string[]).includes(candidate)
    ? (candidate as S3Folder)
    : undefined;
};

const LEGACY_S3_URL =
  /^https?:\/\/(?:s3\.regru\.cloud\/mooncellar-([a-z0-9-]+)|mooncellar-([a-z0-9-]+)\.s3\.regru\.cloud)\/(.+)$/i;

export interface IS3ObjectRef {
  folder: S3Folder;
  key: string;
}

const KEY_SHARD_RE = /^[0-9a-f]{2}$/;
const BASE64URL_RE = /^[A-Za-z0-9_-]+$/;
const EXTENSION_RE = /\.[A-Za-z0-9]{1,16}$/;
const RC_TIMEOUT_MS = 3000;

const PREPOPULATED_SHARD_FOLDERS = new Set<S3Folder>([
  S3_FOLDERS.covers,
  S3_FOLDERS.screenshots,
  S3_FOLDERS.artworks,
  S3_FOLDERS.characters,
]);

const cleanKey = (key: string) => key.replace(/^\/+/, "");

const extensionOfKey = (key: string) => {
  const basename = key.slice(key.lastIndexOf("/") + 1);
  return basename.match(EXTENSION_RE)?.[0] ?? "";
};

const encodeKeyName = (key: string) =>
  `${Buffer.from(key, "utf8").toString("base64url")}${extensionOfKey(key)}`;

const decodeKeyName = (filename: string) => {
  const dot = filename.lastIndexOf(".");
  const encoded = dot === -1 ? filename : filename.slice(0, dot);

  if (!BASE64URL_RE.test(encoded)) return undefined;

  const key = Buffer.from(encoded, "base64url").toString("utf8");

  return encodeKeyName(key) === filename ? key : undefined;
};

export const getS3Shard = (key: string) => {
  const firstSegment = cleanKey(key).split("/")[0];
  return createHash("sha256").update(firstSegment).digest("hex").slice(0, 2);
};

export const toShardedObjectKey = (folder: S3Folder, key: string) => {
  const clean = cleanKey(key);
  return `${folder}/${getS3Shard(clean)}/${encodeKeyName(clean)}`;
};

export const fromShardedObjectKey = (
  storageKey: string
): IS3ObjectRef | undefined => {
  const parts = storageKey.split("/");

  if (parts.length !== 3) return undefined;

  const [folderName, shard, filename] = parts;
  const folder = resolveS3Folder(folderName);

  if (!folder || !KEY_SHARD_RE.test(shard ?? "") || !filename) {
    return undefined;
  }

  const key = decodeKeyName(filename);

  if (!key || getS3Shard(key) !== shard) return undefined;

  return { folder, key };
};

export const getS3ObjectKey = (folder: S3Folder, key: string) => {
  const clean = cleanKey(key);
  return isS3ShardedLayout()
    ? toShardedObjectKey(folder, clean)
    : `${folder}/${clean}`;
};

export const getS3PublicUrl = (folder: S3Folder, key: string) =>
  `${getS3CdnUrl()}/${getS3ObjectKey(folder, key)}`;

export const getS3PublicCacheDirs = (
  folder: S3Folder,
  key: string
): string[] => {
  if (folder === S3_FOLDERS.plans) return [];

  const clean = cleanKey(key);

  if (!clean) return [folder];

  if (isS3ShardedLayout()) {
    const shardDir = `${folder}/${getS3Shard(clean)}`;

    return PREPOPULATED_SHARD_FOLDERS.has(folder)
      ? [shardDir]
      : [folder, shardDir];
  }

  const slash = clean.lastIndexOf("/");

  return [slash === -1 ? folder : `${folder}/${clean.slice(0, slash)}`];
};

const buildRcloneDirParams = (dirs: string[]) => {
  const params: Record<string, string> = {};

  dirs.forEach((dir, index) => {
    params[index === 0 ? "dir" : `dir${index + 1}`] = dir;
  });

  return params;
};

export const invalidateS3PublicCache = async (
  dirs: Iterable<string>,
  logger?: { warn: (message: string) => void }
): Promise<void> => {
  const rcUrl = getS3PublicRcUrl();

  if (!rcUrl) return;

  const uniqueDirs = [...new Set([...dirs].filter(Boolean))];

  if (!uniqueDirs.length) return;

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  const id = process.env.S3_ID;
  const secret = process.env.S3_KEY;

  if (id && secret) {
    headers.Authorization = `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}`;
  }

  const dirParams = buildRcloneDirParams(uniqueDirs);

  try {
    const forgetRes = await fetch(`${rcUrl}/vfs/forget`, {
      method: "POST",
      headers,
      body: JSON.stringify(dirParams),
      signal: AbortSignal.timeout(RC_TIMEOUT_MS),
    });

    if (!forgetRes.ok) {
      logger?.warn(
        `Failed to forget rclone-http VFS cache (${forgetRes.status}) for: ${uniqueDirs.join(", ")}`
      );
      return;
    }

    const refreshRes = await fetch(`${rcUrl}/vfs/refresh`, {
      method: "POST",
      headers,
      body: JSON.stringify({ ...dirParams, _async: true }),
      signal: AbortSignal.timeout(RC_TIMEOUT_MS),
    });

    if (!refreshRes.ok) {
      logger?.warn(
        `Failed to refresh rclone-http VFS cache (${refreshRes.status}) for: ${uniqueDirs.join(", ")}`
      );
    }
  } catch (err) {
    logger?.warn(
      `Failed to sync rclone-http VFS cache for ${uniqueDirs.join(", ")}: ${err instanceof Error ? err.message : String(err)}`
    );
  }
};

const parseFolderPath = (path: string): IS3ObjectRef | undefined => {
  const [name, ...rest] = path.split("/");
  const folder = resolveS3Folder(name);

  if (!folder || !rest.length) return undefined;

  return { folder, key: rest.join("/") };
};

export const getS3LegacyOrigins = () => {
  const configured = (process.env.S3_LEGACY_CDN_URLS ?? "")
    .split(",")
    .map((value) => value.trim().replace(/\/+$/, ""))
    .filter(Boolean);

  return [...new Set([DEFAULT_CDN_URL, DEFAULT_SPACES_ORIGIN, ...configured])];
};

const parseConfiguredUrl = (url: string): IS3ObjectRef | undefined => {
  const cdnPrefix = `${getS3CdnUrl()}/`;

  if (url.startsWith(cdnPrefix)) {
    const rest = url.slice(cdnPrefix.length);
    return fromShardedObjectKey(rest) ?? parseFolderPath(rest);
  }

  for (const origin of getS3LegacyOrigins()) {
    if (!url.startsWith(`${origin}/`)) continue;

    return parseFolderPath(url.slice(origin.length + 1));
  }

  return undefined;
};

export const parseS3ImageUrl = (
  url?: string | null
): IS3ObjectRef | undefined => {
  if (!url) return undefined;

  const configured = parseConfiguredUrl(url);

  if (configured) return configured;

  const legacy = url.match(LEGACY_S3_URL);

  if (!legacy) return undefined;

  const folder = resolveS3Folder(legacy[1] ?? legacy[2]);

  return folder ? { folder, key: legacy[3] } : undefined;
};

export const getS3KeyFromUrl = (
  folder: S3Folder,
  url?: string | null
): string | null => {
  const ref = parseS3ImageUrl(url);

  return ref?.folder === folder ? ref.key : null;
};
