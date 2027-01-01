# Google Drive storage

Status: **optional, experimental.** The default storage is still the DigitalOcean Space. This
page covers the rclone-backed Google Drive setup used when the Space is being retired.

## How it is put together

```text
API (AWS SDK S3, path-style) --> rclone-s3 (internal, :9000) --> Google Drive
Browser <-- Cloudflare <-- nginx <-- rclone-http (read-only, 127.0.0.1:9001) <-- Google Drive
```

- `rclone-s3` (`infra/docker-compose.prod.yml`) is an S3 gateway for the Drive remote. Only the
  `mooncellar` network can reach it; it has no published port. It authenticates with
  `RCLONE_S3_ID`/`RCLONE_S3_KEY`, which the API repeats as `S3_ID`/`S3_KEY`.
- `rclone-http` serves the same `mooncellar` folder read-only on loopback. nginx publishes it as
  `https://cdn.mooncellar.space/<folder>/...` for the public folders; directory listings are
  blocked and `plans` is not exposed. The nginx server block is in
  `infra/nginx/mooncellar.conf` with a 5 GB on-disk `proxy_cache` (`/var/cache/nginx/cdn`, 7-day
  TTL for `200`/`206` with `proxy_cache_lock` and stale-on-error) so repeat reads and Cloudflare
  edge misses do not wait on Google Drive; `2xx` responses carry public cache headers while
  `4xx`/`5xx` answers carry `Cache-Control: no-store`.
- Both services keep directory listings in memory for `--dir-cache-time 6h` and pick up external
  Drive changes via `--poll-interval 15s` (Google Drive Changes API requires `poll-interval` to be
  smaller than `dir-cache-time`; a 1-minute `dir-cache-time` forced full 8 000-entry shard listings
  every minute, while 72 hours risked exhausting host RAM during bulk listings). Both containers
  set `--buffer-size 4M`, `mem_limit` (`1g` for `rclone-s3`, `2g` for `rclone-http`) and a matching
  Go soft memory limit (`GOMEMLIMIT`) so a directory cache spike cannot starve MongoDB or the host.
  `rclone-http` also exposes an internal-only RC endpoint on `:5572` authenticated with
  `RCLONE_S3_ID`/`RCLONE_S3_KEY` so the API (`S3_PUBLIC_RC_URL`) immediately forgets and
  asynchronously refreshes affected shard directories after `PutObject`/`DeleteObject`.
- `rclone serve s3` only accepts the `private` ACL, so the API sets `S3_SKIP_ACL=true` and never
  sends `public-read`. Public access is the responsibility of `rclone-http`.
- `rclone serve s3` uses path-style addressing, so the API sets `S3_FORCE_PATH_STYLE=true`.
- `--drive-use-trash=false` is passed to both services: a delete must really remove the file,
  otherwise trashed files keep counting against the 5 TB quota.

## Sharded key layout

Google Drive is folder-based and lists a folder's children page by page (1000 at a time).
Keeping the Space layout would put about 390,000 game folders inside `covers` alone, which makes
path resolution and prefix listings impractical. With `S3_SHARDED_LAYOUT=true` an object's
logical key `<folder>/<key>` is stored as:

```text
<folder>/<shard>/<base64url(key)><extension>
```

- The shard is the first two hex digits of `sha256(first path segment of key)`, so all keys of
  one game/user share a shard and a prefix such as `slug/` can be listed through one shard folder.
- The filename is the URL-safe base64 of the whole logical key plus its extension, so rclone and
  Drive keep serving the right MIME type. The URL holds the same physical path; the API decodes
  it back to the logical key everywhere (`parseS3ImageUrl`, `getKeyFromUrl`, listings).

`S3_SHARDED_LAYOUT=false` (the default) keeps the old `<folder>/<key>` layout. The new code
recognizes both layouts when parsing stored URLs so the cutover does not have to be atomic for
reads, and `S3_LEGACY_CDN_URLS` adds old CDN origins (the old Spaces origins are built in).

## One-time setup

1. Configure the Drive remote with `rclone config` (type `drive`). A personal Google One account
   needs the user's OAuth token, not a service account (service accounts have no My Drive quota).
   Use `scope = drive.file` if possible: the token then only sees files created by rclone.
   Then create the folders through rclone, because a `drive.file` token cannot see folders made
   by hand in the Drive UI:

   ```bash
   rclone mkdir gdrive:MoonCellar/mooncellar
   ```

2. Copy the config to the server as `/opt/mooncellar/rclone/rclone.conf` (`chmod 600`). The
   directory must exist before the infra deploy: compose mounts it with
   `create_host_path: false`.

3. Store the rclone gateway variables in the `RCLONE_ENV` repository secret; the deploy appends
   them to `infra/.env`:

   ```dotenv
   RCLONE_CONFIG_DIR=/opt/mooncellar/rclone
   RCLONE_S3_ID=<same value as the API's S3_ID>
   RCLONE_S3_KEY=<same value as the API's S3_KEY>
   # Optional, these are the defaults:
   # RCLONE_S3_REMOTE=gdrive:MoonCellar
   # RCLONE_PUBLIC_REMOTE=gdrive:MoonCellar/mooncellar
   ```

4. Add a proxied Cloudflare DNS record for `cdn.mooncellar.space` pointing at the origin, and a
   cache rule for it (`http.host eq "cdn.mooncellar.space"` → cache eligible). The zone's existing
   cache rules are scoped to the site hosts, so they do not cover this name. Verify with
   `curl -sI https://cdn.mooncellar.space/... | grep -i cf-cache-status` that the second request
   is a `HIT`.

5. Deploy the infra change. It starts `rclone-s3` and `rclone-http`, installs the nginx server
   block and issues a certificate that includes `cdn.mooncellar.space` (the deploy derives the
   SAN list from `server_name`, so the DNS record should exist first).

## Moving the data and URLs

The API container contains the scripts and the `bun` runtime. Set the source (Spaces) and
destination (rclone) credentials on the command line; never put them in the repository.

```bash
# smoke test first
docker exec -w /app/apps/api \
  -e DEST_S3_ID=... -e DEST_S3_KEY=... \
  -e DEST_S3_ENDPOINT=http://rclone-s3:9000 \
  mooncellar-backend bun scripts/migrate-s3-layout.ts --folders=common,avatars --limit=20

# the whole archive; it skips objects whose destination already has the same size,
# so an interrupted run can be started again
docker exec -w /app/apps/api \
  -e DEST_S3_ID=... -e DEST_S3_KEY=... \
  -e DEST_S3_ENDPOINT=http://rclone-s3:9000 \
  mooncellar-backend bun scripts/migrate-s3-layout.ts --concurrency=16
```

The source is the container's own current storage (`S3_ID`/`S3_KEY`/`S3_ENDPOINT`/`S3_BUCKET`),
so the Spaces credentials never appear on the command line; `SOURCE_S3_*` overrides them.
`DEST_S3_ID`/`DEST_S3_KEY` are the `RCLONE_S3_ID`/`RCLONE_S3_KEY` values from `RCLONE_ENV`.
`--concurrency` is the number of objects copied in parallel. Drive accepts a PUT in roughly 2-3
seconds, so the full archive (millions of objects) takes days; watch `rclone-s3` logs and Drive's
storage usage during the run. `--check` compares sizes at the destination without writing.

For the later delta pass — objects uploaded to the Space while the main copy was running — add
`--fast-skip`: the script lists the destination keys once per folder (the sharded folders keep
that listing small) and skips matching sizes without a `HEAD` per existing object. Use
`--check --fast-skip` to verify that pass; plain copy still sends a `HEAD` for every object.

After the objects are copied, rewrite the stored URLs. Run the script against every database
that stores them — production `games`, and the dev copy (a separate database) if its API will
use the Drive storage:

```bash
# dry run
docker exec -w /app/apps/api mooncellar-backend \
  bun scripts/migrate-s3-urls.ts --to=https://cdn.mooncellar.space
# apply
docker exec -w /app/apps/api mooncellar-backend \
  bun scripts/migrate-s3-urls.ts --to=https://cdn.mooncellar.space --apply
```

The script reads `MONGO_DB_NAME` (default `games`, overridable with `--db=<name>`), so running it
inside `mooncellar-backend-dev` rewrites `games_dev` rather than touching production `games`.

The script rewrites `games.cover`, `screenshots`, `artworks`, `backgroundImage`, `bannerImage`,
`characters.mugShot`, `users.avatar`/`background`, `gamecomments.body`, `playthroughs.comment`,
`userlogs.text`, `generatedimages.url`, `articles.image`/`content`. It is safe to run again:
already rewritten URLs stay the same. Plan attachments store keys, not URLs, and need no rewrite.

Cutover order:

1. Stop writes (the API container and any local API pointed at the same database; crons stop
   with the API).
2. Run the copy again with `--fast-skip` to pick up objects uploaded during the migration.
3. Run the URL rewrite dry run, then `--apply`.
4. Set the API environment and deploy the new code (below).
5. Start the API and web, verify an upload, a public image from `cdn.mooncellar.space`, a plan
   attachment and the dev host. Keep the old Space intact until the site has run on Drive for a
   while.

API environment for the Drive setup, stored in the `STORAGE_DRIVE_ENV` repository secret; the
deploy overrides those keys in the `.env` written from `HOST_ENV_API` and `HOST_ENV_API_DEV`
(or set `STORAGE_DRIVE_ENV_DEV` to switch only `dev` while keeping production on Spaces):

```dotenv
S3_ENDPOINT=http://rclone-s3:9000
S3_BUCKET=mooncellar
S3_ID=<RCLONE_S3_ID>
S3_KEY=<RCLONE_S3_KEY>
S3_CDN_URL=https://cdn.mooncellar.space
S3_PUBLIC_RC_URL=http://rclone-http:5572
S3_FORCE_PATH_STYLE=true
S3_SKIP_ACL=true
S3_SHARDED_LAYOUT=true
S3_LEGACY_CDN_URLS=https://mooncellar.sfo3.cdn.digitaloceanspaces.com,https://mooncellar.sfo3.digitaloceanspaces.com
```

Set it only at the cutover; while the secret is absent the API keeps the old Space. The dev API
takes the same override on its next deploy, so rewrite the dev database's URLs or leave the dev
site on the old storage until then. `apps/web` already allows `cdn.mooncellar.space` in
`images.remotePatterns` and the image proxy allowlist.

## Rollback

The migration does not delete objects from the old Space. To go back: rewrite the URLs with
`--to=<old CDN origin> --layout=legacy` and restore the old API environment together with an
older code revision. The URL rewrite understands the sharded layout, so the reverse rewrite
works while the Drive objects are still there. Do not delete the Space until the rollback window
has passed.

## Known costs

- **Reads**: an edge cache hit behaves like the old CDN; a cache miss is roughly 2-2.5x slower in
  TTFB, and the `next/image` optimizer adds its own disk cache on the web server.
- **Writes**: a `PutObject` takes about 2-3 seconds; every upload request waits for it.
- **Deletes**: `rclone serve s3` deletes one object at a time for a batch request. In the sharded
  layout the API sends individual deletes 16 at a time, but orphan cleanup and `clearFolder` are
  still much slower than S3 batch deletes. The orphan scan also treats freshly migrated objects as
  new because Drive's modification time is the copy time, so `minAgeDays` hides them for a week.
- **Availability**: the site's images depend on one Google account and its subscription; keep
  the old Space (or another backup) until you decide the savings are worth it.
