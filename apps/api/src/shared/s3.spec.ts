import {
  fromShardedObjectKey,
  getS3KeyFromUrl,
  getS3ObjectKey,
  getS3PublicUrl,
  getS3Shard,
  parseS3ImageUrl,
  toShardedObjectKey,
} from "./s3";

const originalEnv = process.env;

describe("s3 storage layout", () => {
  beforeEach(() => {
    process.env = { ...originalEnv };
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it("packs a key into a two-character shard and a URL-safe file name", () => {
    const storageKey = toShardedObjectKey("covers", "the-witcher/abc123.jpg");
    const [folder, shard, filename] = storageKey.split("/");

    expect(folder).toBe("covers");
    expect(shard).toBe(getS3Shard("the-witcher/abc123.jpg"));
    expect(filename).not.toContain("/");
    expect(filename.endsWith(".jpg")).toBe(true);
  });

  it("round-trips keys with and without an extension", () => {
    const image = toShardedObjectKey("covers", "the-witcher/abc123.jpg");
    const filters = toShardedObjectKey("common", "filters");

    expect(fromShardedObjectKey(image)).toEqual({
      folder: "covers",
      key: "the-witcher/abc123.jpg",
    });
    expect(fromShardedObjectKey(filters)).toEqual({
      folder: "common",
      key: "filters",
    });
  });

  it("keeps all keys of the same first segment in one shard", () => {
    expect(getS3Shard("the-witcher/one.jpg")).toBe(
      getS3Shard("the-witcher/two.png")
    );
  });

  it("uses the sharded layout only when the flag is on", () => {
    process.env.S3_CDN_URL = "https://cdn.example.test";

    expect(getS3ObjectKey("covers", "slug/id.jpg")).toBe("covers/slug/id.jpg");
    expect(getS3PublicUrl("covers", "slug/id.jpg")).toBe(
      "https://cdn.example.test/covers/slug/id.jpg"
    );

    process.env.S3_SHARDED_LAYOUT = "true";

    expect(getS3ObjectKey("covers", "slug/id.jpg")).toBe(
      toShardedObjectKey("covers", "slug/id.jpg")
    );
    expect(getS3PublicUrl("covers", "slug/id.jpg")).toBe(
      `https://cdn.example.test/${toShardedObjectKey("covers", "slug/id.jpg")}`
    );
  });

  it("parses sharded URLs and keeps returning the logical key", () => {
    process.env.S3_CDN_URL = "https://cdn.example.test";
    process.env.S3_SHARDED_LAYOUT = "true";

    const logical = "the-witcher/abc123.jpg";
    const url = `https://cdn.example.test/${toShardedObjectKey("covers", logical)}`;

    expect(parseS3ImageUrl(url)).toEqual({
      folder: "covers",
      key: logical,
    });
    expect(getS3KeyFromUrl("covers", url)).toBe(logical);
    expect(getS3KeyFromUrl("screenshots", url)).toBeNull();
  });

  it("still recognizes the old layout and legacy origins", () => {
    process.env.S3_CDN_URL = "https://cdn.example.test";
    process.env.S3_SHARDED_LAYOUT = "true";

    expect(
      parseS3ImageUrl("https://cdn.example.test/covers/the-witcher/abc123.jpg")
    ).toEqual({ folder: "covers", key: "the-witcher/abc123.jpg" });

    expect(
      parseS3ImageUrl(
        "https://mooncellar.sfo3.cdn.digitaloceanspaces.com/covers/the-witcher/abc123.jpg"
      )
    ).toEqual({ folder: "covers", key: "the-witcher/abc123.jpg" });

    expect(
      parseS3ImageUrl(
        "https://mooncellar-covers.s3.regru.cloud/the-witcher/abc123.jpg"
      )
    ).toEqual({ folder: "covers", key: "the-witcher/abc123.jpg" });
  });
});
