import {
  fromShardedObjectKey,
  getS3KeyFromUrl,
  getS3ObjectKey,
  getS3PublicCacheDirs,
  getS3PublicUrl,
  getS3Shard,
  invalidateS3PublicCache,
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

  it("computes public cache directories per folder and layout", () => {
    process.env.S3_SHARDED_LAYOUT = "true";

    expect(getS3PublicCacheDirs("plans", "plan-1/doc.pdf")).toEqual([]);
    expect(getS3PublicCacheDirs("covers", "the-witcher/abc123.jpg")).toEqual([
      `covers/${getS3Shard("the-witcher/abc123.jpg")}`,
    ]);
    expect(getS3PublicCacheDirs("avatars", "user-1.jpg")).toEqual([
      "avatars",
      `avatars/${getS3Shard("user-1.jpg")}`,
    ]);

    process.env.S3_SHARDED_LAYOUT = "false";

    expect(getS3PublicCacheDirs("covers", "the-witcher/abc123.jpg")).toEqual([
      "covers/the-witcher",
    ]);
    expect(getS3PublicCacheDirs("avatars", "user-1.jpg")).toEqual(["avatars"]);
  });

  it("forgets and asynchronously refreshes deduplicated dirs on rclone-http RC", async () => {
    const originalFetch = global.fetch;
    const calls: Array<{ url: string; init?: RequestInit }> = [];

    global.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push({ url: String(input), init });
      return new Response(JSON.stringify({}), { status: 200 });
    }) as typeof fetch;

    try {
      process.env.S3_PUBLIC_RC_URL = "http://rclone-http:5572/";
      process.env.S3_ID = "rc-user";
      process.env.S3_KEY = "rc-pass";

      await invalidateS3PublicCache(["covers/0a", "covers/0a", "avatars", ""]);

      expect(calls).toHaveLength(2);
      expect(calls[0].url).toBe("http://rclone-http:5572/vfs/forget");
      expect(calls[1].url).toBe("http://rclone-http:5572/vfs/refresh");
      expect(JSON.parse(String(calls[0].init?.body))).toEqual({
        dir: "covers/0a",
        dir2: "avatars",
      });
      expect(JSON.parse(String(calls[1].init?.body))).toEqual({
        dir: "covers/0a",
        dir2: "avatars",
        _async: true,
      });
      expect(
        (calls[0].init?.headers as Record<string, string>).Authorization
      ).toBe(`Basic ${Buffer.from("rc-user:rc-pass").toString("base64")}`);
    } finally {
      global.fetch = originalFetch;
    }
  });

  it("skips RC sync when S3_PUBLIC_RC_URL is unset and logs without throwing on failure", async () => {
    const originalFetch = global.fetch;
    const warnings: string[] = [];
    let fetchCount = 0;

    global.fetch = (async () => {
      fetchCount++;
      throw new Error("connection refused");
    }) as typeof fetch;

    try {
      delete process.env.S3_PUBLIC_RC_URL;
      await invalidateS3PublicCache(["covers/0a"], {
        warn: (msg) => warnings.push(msg),
      });
      expect(fetchCount).toBe(0);

      process.env.S3_PUBLIC_RC_URL = "http://rclone-http:5572";
      await invalidateS3PublicCache(["covers/0a"], {
        warn: (msg) => warnings.push(msg),
      });
      expect(fetchCount).toBe(1);
      expect(warnings).toHaveLength(1);
      expect(warnings[0]).toContain("connection refused");
    } finally {
      global.fetch = originalFetch;
    }
  });
});
