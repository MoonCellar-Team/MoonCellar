// ISR cache that never writes to disk.
//
// The default FileSystemCache persists every on-demand rendered page into
// .next/server/app with no size limit. Crawlers walking the /games catalog
// filled the server disk that way (~40 GB in a day). With flushToDisk off it
// still serves build-time prerendered pages from disk, but keeps new entries
// only in its in-memory LRU, bounded by `cacheMaxMemorySize`.
//
// Relies on a Next.js internal module, so re-check this path on Next upgrades.
const { LRUCache } = require("next/dist/server/lib/lru-cache");
const FileSystemCache =
  require("next/dist/server/lib/incremental-cache/file-system-cache").default;

const PATCHED = Symbol.for("mooncellar.cacheSizePatched");

const stringSize = (value) =>
  typeof value === "string" ? value.length * 2 : 0;
const bufferSize = (value) => (value ? value.length : 0);

const segmentSize = (segments) => {
  if (!segments) return 0;
  let size = 0;
  for (const [segmentPath, buffer] of segments) {
    size += stringSize(segmentPath) + bufferSize(buffer);
  }
  return size;
};

const entrySize = ({ value }, key) => {
  const keySize = stringSize(key);
  if (!value) return keySize + 16;

  switch (value.kind) {
    case "APP_PAGE":
      return (
        keySize +
        stringSize(value.html) +
        bufferSize(value.rscData) +
        bufferSize(value.postponed) +
        segmentSize(value.segmentData)
      );
    case "APP_ROUTE":
      return keySize + stringSize(value.body);
    case "FETCH":
      return (
        keySize +
        stringSize(value.data?.body) +
        stringSize(JSON.stringify(value.data?.headers ?? {}))
      );
    case "REDIRECT":
      return keySize + stringSize(JSON.stringify(value.props));
    case "PAGES":
      return (
        keySize +
        stringSize(value.html) +
        stringSize(JSON.stringify(value.pageData))
      );
    default:
      return keySize + 64;
  }
};

module.exports = class MemoryOnlyCacheHandler extends FileSystemCache {
  constructor(ctx) {
    super({ ...ctx, flushToDisk: false });

    if (FileSystemCache.memoryCache && !globalThis[PATCHED]) {
      FileSystemCache.memoryCache = new LRUCache(
        FileSystemCache.memoryCache.maxSize,
        entrySize
      );
      globalThis[PATCHED] = true;
    }

    globalThis.__mooncellarCache = FileSystemCache.memoryCache;
  }
};
