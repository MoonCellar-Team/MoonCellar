# Developer server

A second copy of the web app, the API and the game service at `dev.mooncellar.space`, deployed
from the `dev` branch, each on a database of its own. Every page of it is behind the admin sign-in — the same gate
`status.mooncellar.space` has, extended to the whole host.

What it is for: trying a change on the real stack — nginx, cookies, sockets, the API's rate limits
— before it reaches `main`. `next dev` and a local API do not reproduce any of that.

The dev server is deliberately small: **the web app, the API, the game service and the database
copies, nothing else.** Loki, Alloy, Grafana, Prometheus, SearXNG, the mail container and coturn are
not duplicated on it.

Deployment variables live in [`deploy-env.md`](deploy-env.md); this file covers what the dev server
runs, how it is gated and what it costs.

## What runs

| Host                        | Container                 | Published        | Inside | Memory cap | Image                            |
| --------------------------- | ------------------------- | ---------------- | ------ | ---------- | -------------------------------- |
| `dev.mooncellar.space`      | `mooncellar-frontend-dev` | `127.0.0.1:3112` | 3111   | 1 GB       | `mooncellar-frontend-dev:latest` |
| `api-dev.mooncellar.space`  | `mooncellar-backend-dev`  | `127.0.0.1:3230` | 3228   | 768 MB     | `mooncellar-backend-dev:latest`  |
| `game-dev.mooncellar.space` | `mooncellar-game-dev`     | `127.0.0.1:3231` | 3229   | 512 MB     | `mooncellar-game-dev:latest`     |

All three are on the `mooncellar` network, so the frontend reaches `http://mooncellar-backend-dev:3228`
and `http://mooncellar-game-dev:3229` by name. MongoDB is not duplicated either: the dev services
join the production stack's network and connect to the same `mongodb` container, each to a database
of its own (`games_dev`, `game_dev`). Loki, Alloy, Grafana, Prometheus, SearXNG, mail and coturn are
not duplicated — there is no second log, metric or mail stack, and the dev game service runs with
`PROMETHEUS_ENABLED=false` and no `LOKI_HOST`.

**The dev game service is reachable from the internet, and that is a deliberate choice.** A game
port talks to it with an `Authorization: Bearer` game token, so a password on the host would break
every client; the host is instead harmless: it holds a copy of `game` (`game_dev`), its accounts and
tokens are the copied ones, and nothing it writes reaches production. The dev site's play pages use
`game-dev.mooncellar.space`: `GAME_PUBLIC_URL` in
`apps/web/src/lib/shared/constants/common.ts` falls back to it whenever the browser is on a `dev.`
host, so a missing `NEXT_PUBLIC_GAME_URL` cannot quietly point the dev site at production again.

The dev containers are named `-dev` and the images carry a `-dev` tag, so a deploy of one environment
never touches the other. Nginx routes by host, not by port, so a dev container that fails to start
leaves production serving.

## Access control

Two halves, and both are needed:

- **Every page: the web middleware** (`apps/web/src/proxy.ts`). On a `dev.` host it answers
  `/dev/login` and `/dev/no-access` and sends everything else — pages, `_next` assets, images — to
  one of them. A request with no session is redirected to `/dev/login?next=<path>`, an ordinary
  account gets `/dev/no-access`, and an expired session is refreshed by `StatusGate`. The decision
  on 200/401/403 is the API's `GET /admin/access`, so the cookie is never trusted on its own.
- **Every data call: the API's `DevAdminGuard`** (`apps/api/src/module/dev-admin/dev-admin.guard.ts`),
  registered as a global guard when `ADMIN_ONLY=true`. It lets `/auth`, `/health` and `/metrics`
  through so a session can be started and the container checked, and demands the admin role for
  everything else.

**The API gate only applies to traffic that came through nginx**: a request without
`X-Forwarded-For` is treated as an internal one and passes. That is the same model as the rate
limits ([`rate-limits.md`](rate-limits.md)) and it has to be this way — the web container's own
server-side fetches carry no session cookie and no forwarding header, so a gate that demanded a
session from every request would break every server render. The consequence is that the gate
protects what a browser can reach, which is what it is for.

Both layers are inert in production: no `dev.` host resolves to the host, and `HOST_ENV_API` never
sets `ADMIN_ONLY`. Do not remove the middleware branch to "clean up" — it is the only thing standing
between an anonymous visitor and the dev pages.

### Why not nginx `auth_basic`

The production cookies are `accessMoonToken` and `refreshMoonToken` on `.mooncellar.space`. One
domain-level cookie jar is shared by every subdomain, so a dev sign-in through the real, unprefixed
names would replace the admin's production session, and signing in on production would replace the
dev one; the API's `clearAuthCookies` on logout would end the other environment's session too. Both
halves therefore read the names from one env var each — `NEXT_PUBLIC_AUTH_COOKIE_PREFIX` in the web,
`AUTH_COOKIE_PREFIX` in the API — and `HOST_ENV_*_DEV` sets it to `dev_`. The names become
`dev_accessMoonToken` and `dev_refreshMoonToken`, and the two environments stop seeing each other's
session. The two values must match: the web's copy is inlined into the middleware bundle at build
time, and a mismatch means the middleware looks for a cookie the API never set.

`JWT_SECRET` must also differ. With a shared key a dev token is a valid production token — the
prefix hides it from the browser, not from anyone who sends it by hand.

### Search engines

`dev.mooncellar.space` answers `X-Robots-Tag: noindex, nofollow` on every response and a
`Disallow: /` `robots.txt`; `api-dev` does the same. The API also runs with `DISABLE_CRONS=true`, so
the IndexNow job does not submit dev URLs to search engines.

## Release flow

A task lives on `dev` and ends there: its pull request targets `dev`, the merge rolls the dev
server, and the change is tried on `dev.mooncellar.space` before the task is marked done.

Production is a separate, batched release. `dev` is merged into `main` as its own pull request once
enough changes have accumulated or something critical cannot wait, and only that merge deploys
production — a finished task is never a reason to update production. A fix that cannot wait is cut
from `main`, gets its own pull request to `main` with the same explicit confirmation, and `main` is
merged back into `dev` afterwards so the branches do not drift. The rules are in
[`CLAUDE.md`](../CLAUDE.md) and [`CONTRIBUTING.md`](../CONTRIBUTING.md).

## How a deploy works

`dev` and `main` share one workflow. `.github/workflows/ci.yml` deploys on a push to either branch
and picks the environment from the branch name:

| Push to | Images                                      | Containers           | Docs, Storybook    | Infra (nginx, compose, certificate) |
| ------- | ------------------------------------------- | -------------------- | ------------------ | ----------------------------------- |
| `dev`   | `mooncellar-{frontend,backend}-dev:latest`  | the `-dev` two       | skipped            | **never**                           |
| `main`  | `mooncellar-{frontend,backend,game}:latest` | the production three | built and deployed | applied                             |

So a dev push is a plain rollout of two containers behind the config nginx already has. A change
to `infra/nginx/mooncellar.conf` reaches the server only from `main`: merge it there first, and the
dev hosts start answering.

**The certificate is reissued by that infra deploy** from every `server_name` in the new config
(`certbot certonly --renew-with-new-domains … $DOMAINS` in the workflow), so a new host needs only its
`A` record in place before the merge — DNS must already resolve, or certbot fails and the deploy
stops before installing the config.

## One-time setup

1. **DNS** — three `A` records pointing at the host: `dev`, `api-dev.mooncellar.space` and
   `game-dev.mooncellar.space`. Same proxy mode as the existing records. The `server_name` list in
   `infra/nginx/mooncellar.conf` is what the certificate is issued from, so a new host needs a block
   there before the certificate covers it.
2. **Secrets** — `HOST_ENV_WEB_DEV`, `HOST_ENV_API_DEV` and `HOST_ENV_GAME_DEV`
   (`gh secret set HOST_ENV_WEB_DEV < web-dev.env`). The contents are listed below. `HOST_ENV_INFRA`
   and the `TURN_SECRET` secret are shared, not duplicated.
3. **The branch** — `git push origin main:dev` (or a PR that merges into `dev`), then merge the
   nginx and workflow change to `main` so the dev hosts exist. The next push to `dev` rolls the
   containers out.
4. **The database** — the dev API starts against an empty `games_dev`; copy production once so the
   catalogue, the admin account and the search index are there. Run the **Seed dev database**
   action (Actions → _Seed dev database_ → _Run workflow_), which copies
   `infra/scripts/dev-db-copy.sh` and `infra/scripts/dev-2fa-rekey.mjs` to the host and runs the
   copy twice, once for `games → games_dev` and once for `game → game_dev`:

   ```sh
   sh /root/infra/scripts/dev-db-copy.sh                        # skips a filled games_dev
   SRC=game DST=game_dev sh /root/infra/scripts/dev-db-copy.sh  # and a filled game_dev
   sh /root/infra/scripts/dev-db-copy.sh --force                # replaces it
   ```

   The action takes a `force` input; the script is idempotent, so a second run without `--force`
   prints what each database already holds and exits 0. A database that exists but holds no
   documents counts as empty and is copied — the game service creates its collections on boot, so
   `game_dev` is always "there" before the first seed.

   The copy re-encrypts every `twoFactor.totpSecretEncrypted` with the dev `JWT_SECRET`
   (`infra/scripts/dev-2fa-rekey.mjs`, run inside `mooncellar-backend-dev`). The TOTP secret is
   encrypted with a key derived from `JWT_SECRET`, and the two environments deliberately use
   different ones — without the rekey the dev sign-in answers `500` with "Something went wrong on
   the server" as soon as a code is submitted, because the cached secret cannot be decrypted. The
   script skips a value it can already decrypt with the dev key, so it is safe to re-run. Measured on the production host: the dump is
   487 MB and takes 29 s, the restore about 40 s for 1,126,332 documents across 35 collections,
   and a fresh `games_dev` occupies 1.3 GB (894 MB of data files and 425 MB of indexes — less than
   production's 2.4 GB, because a bulk restore writes everything once, without the fragmentation
   a live database accumulates). `game` is small: 11.2 MB in production, 1,224 documents across 6
   collections, and `game_dev` takes 9.2 MB.

   The credentials are the `mongodb` container's own `MONGO_INITDB_ROOT_USERNAME` and
   `MONGO_INITDB_ROOT_PASSWORD` — the names compose passes to the official image, **not** the
   `MONGO_ROOT_*` names used in `infra/.env`. That is why every command runs through
   `docker exec ... sh -c` and reads them inside the container: a `mongodump` without `-u`/`-p`
   connects anonymously and fails with `Command dbStats requires authentication`, and the host's
   variable names do not exist there. The script deletes its archive as the last step, so the
   487 MB never stays on the disk.

   **The copied users keep their production password hashes** — reset the admin password in
   `games_dev` if the dev server must not accept a production password. Writes on dev land in
   `games_dev` and never reach `games`.

## Environment files

Only what differs from production is listed; everything else is copied from the production file.

### `HOST_ENV_WEB_DEV`

| Variable                                                                 | Value                                                                                                                                    |
| ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_API_URL`                                                    | `https://api-dev.mooncellar.space`                                                                                                       |
| `INTERNAL_API_URL`                                                       | `http://mooncellar-backend-dev:3228`                                                                                                     |
| `NEXT_PUBLIC_FRONT_URL`                                                  | `https://dev.mooncellar.space`                                                                                                           |
| `NEXT_PUBLIC_GAME_URL`                                                   | `https://game-dev.mooncellar.space`                                                                                                      |
| `INTERNAL_GAME_URL`                                                      | `http://mooncellar-game-dev:3229`                                                                                                        |
| `NEXT_PUBLIC_CORS_SERVER`                                                | `https://dev.mooncellar.space`                                                                                                           |
| `NEXT_PUBLIC_AUTH_COOKIE_PREFIX`                                         | `dev_`                                                                                                                                   |
| `NEXT_PUBLIC_APP_VERSION`                                                | `dev`                                                                                                                                    |
| `NEXT_PUBLIC_FARO_APP_NAME`                                              | `mooncellar-dev` — a production build always starts Faro, so without its own name the dev telemetry mixes into the production dashboards |
| `REVALIDATE_SECRET`, `METRICS_TOKEN`, `LOKI_HOST`, `GEO_BLOCK_COUNTRIES` | same as production                                                                                                                       |

`NEXT_PUBLIC_*` is inlined at build time, so changing a dev value needs a rebuild — push to `dev`,
not a restart.

### `HOST_ENV_API_DEV`

| Variable                                            | Value                                                             |
| --------------------------------------------------- | ----------------------------------------------------------------- |
| `MONGO_CONNECTION_STRING`                           | the production URI                                                |
| `MONGO_DB_NAME`                                     | `games_dev`                                                       |
| `JWT_SECRET`                                        | a **different** long random string                                |
| `AUTH_COOKIE_PREFIX`                                | `dev_`                                                            |
| `ADMIN_ONLY`                                        | `true`                                                            |
| `FRONT_URL`                                         | `https://dev.mooncellar.space`                                    |
| `EXTRA_CORS_ORIGINS`                                | `https://dev.mooncellar.space`                                    |
| `DISABLE_CRONS`                                     | `true`                                                            |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`             | the same pair as production, or push subscriptions from dev break |
| `SMTP_HOST`                                         | unset — no mail is sent from dev                                  |
| `LOKI_HOST`, `METRICS_TOKEN`, the AI and Steam keys | same as production                                                |

`ADMIN_ONLY=true` registers `DevAdminGuard` for every route. The API listens on 3228 inside the
container; the deploy publishes 3230 for nginx and health-checks that port.

### `HOST_ENV_GAME_DEV`

The game service starts from this file only; everything it does not set keeps its production default.

| Variable                   | Value                                                                                             |
| -------------------------- | ------------------------------------------------------------------------------------------------- |
| `MONGO_CONNECTION_STRING`  | the production URI                                                                                |
| `MONGO_DB_NAME`            | `game_dev`                                                                                        |
| `PORT`                     | `3229`                                                                                            |
| `API_URL`                  | `http://mooncellar-backend-dev:3228`                                                              |
| `CORS_ORIGIN`              | `https://dev.mooncellar.space,http://localhost:3000`                                              |
| `LOCAL_CONNECTION`         | `http://localhost:3000`                                                                           |
| `PROMETHEUS_ENABLED`       | `false` — nothing scrapes it, so its metrics route stays closed                                   |
| `METRICS_TOKEN`            | its own random string, not the production one                                                     |
| `TURN_SECRET`, `TURN_URLS` | appended by the build from the shared `TURN_SECRET`, with `game.mooncellar.space:3478` as the URL |

`MONGO_DB_NAME` and `CORS_ORIGIN` exist for this deployment: `apps/game` used to hard-code
`dbName: "game"` and a single CORS origin, which would have pointed the dev game service at the
production database. The name defaults to `game` and the origin list always keeps
`https://mooncellar.space`, so a production container without these variables behaves as before.

## Disk and memory footprint

Measured on the production host on 2026-12-13, before the dev server existed.

The host: 6 vCPU, 11.96 GB RAM (5.85 GB used, 6.1 GB available), 975 MB swap of which 493 MB was
already in use, 117 GB disk of which **45 GB free**. Docker held 23 images (16.03 GB, 7.69 GB
reclaimable), 2.15 GB of container writable layers and 1.73 GB of volumes; `/var/lib/docker` was
33 GB in total, because old image versions are never pruned and an unused `gitlab/gitlab-ce` image
sits at 3.78 GB.

| What the dev server adds                                                                                                                                                                                                                    | Size                                                                                                                                                                                                                                                                                                                                                                                                      |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Three images (`frontend` 1.62 GB, `backend` 1.44 GB and `game` 1.44 GB as they measure)                                                                                                                                                     | **≈0.4 GB in practice.** Those sizes are per image and count every layer; most of it is shared with production and with each other. Measured across the first dev deploy: `docker system df` went from 16.03 GB to 16.41 GB of images, and `/var/lib/docker` from 33 GB to 34 GB. Budget **0.4–4.5 GB**, the upper end being a dev branch whose `bun.lock` differs enough to invalidate the install layer |
| The `games_dev` database inside the existing `mongod` — production holds 2.3 GB of documents and takes 2.4 GB on disk (1702 MB of data files and 726 MB of indexes); a fresh copy measured 1.3 GB (894 MB of data files, 425 MB of indexes) | **1.3–2.4 GB**, plus ≈0.6 GB of the journal, inside `/root/mongodb` (3.1 GB today → ≈5–6 GB)                                                                                                                                                                                                                                                                                                              |
| The `game_dev` database — `game` takes 11.2 MB in production; the copy measured 9.2 MB                                                                                                                                                      | **≈10 MB**                                                                                                                                                                                                                                                                                                                                                                                                |
| The dump used for the one-time copy, deleted by the script when it finishes                                                                                                                                                                 | 487 MB, transient                                                                                                                                                                                                                                                                                                                                                                                         |
| Container writable layers and their log files (capped at 3 × 25 MB per container)                                                                                                                                                           | ≈0.3 GB                                                                                                                                                                                                                                                                                                                                                                                                   |
| Dev log lines forwarded to the production Loki                                                                                                                                                                                              | 0.1–0.5 GB/month, unbounded — Loki has no retention configured on this host                                                                                                                                                                                                                                                                                                                               |

**Budget: 4.7–7.6 GB of the 43 GB free, so 35–38 GB stay free.** The assumption behind it: the
dev images share their heavy layers with production. Two things break that assumption — a dev branch
far from the deployed `main` (different `bun.lock` invalidates the install layer, adding the whole
3 GB) and images that are never pruned. Pruning is the cheap headroom: `docker image prune -a`
reclaims 7.69 GB today, and dropping the unused `gitlab-ce` and `portainer` images another 3.9 GB,
which together more than cover the dev server.

Memory is the tighter constraint, not the disk. Measured on the same host once `games_dev`
existed:

| Holder                                                                                     | Resident                                                                                                                                                           |
| ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `mongodb`                                                                                  | **4.86 GB** — the WiredTiger cache is auto-sized to 5.34 GB and held 4.33 GB, while the whole catalogue is 3.0 GB on disk (2.3 GB of documents, 0.7 GB of indexes) |
| `mooncellar-frontend` (1.5 GiB under real traffic, 2 GB cap)                               | 1.5 GB                                                                                                                                                             |
| `grafana`                                                                                  | 484 MB                                                                                                                                                             |
| `mooncellar-backend`                                                                       | 399 MB                                                                                                                                                             |
| `loki`, `searxng`, `mooncellar-game`, `alloy`, `prometheus`, mail, coturn, portainer, xray | ≈0.55 GB together                                                                                                                                                  |

That is 8.5 GB of 11.68 GB used, **3.45 GB available**, and 668 MB of the 975 MB swap already in
use — with the memory pressure stall average at 0, so nothing is thrashing today.

The dev pair adds:

| What                      | Steady                                                       | Peak                                   |
| ------------------------- | ------------------------------------------------------------ | -------------------------------------- |
| `mooncellar-backend-dev`  | 187 MB measured (the production process without its traffic) | 0.5 GB                                 |
| `mooncellar-game-dev`     | 97 MB measured                                               | 0.5 GB                                 |
| `mooncellar-frontend-dev` | 110 MB measured, a Next.js server serving one person         | 1.0–1.5 GB for a cold catalogue render |

**So dev fits, with about 3 GB still available at steady state and about 2 GB at the worst render**
(`free -g` on the running stack: 8 GB used, 3 GB available, of which the three dev containers took
about 0.4 GB).
The 1 GB cap on the dev frontend is the one number to watch: production sits at 1.5 GiB under real
traffic, so a first uncached render on dev can come close to the cap, and hitting it kills the
container with exit 137 instead of swapping. If that happens, raise the cap to `2g` and take the
memory back from MongoDB.

MongoDB's cache is the real headroom. The image auto-sizes it to half of RAM minus 1 GB (5.34 GB
here) while the whole dataset is 3.7 GB across both databases and only 4.33 GB of that cache is in
use. `--wiredTigerCacheSizeGB 3` in `infra/docker-compose.prod.yml` would return about 2 GB to the
system at the cost of one `mongod` restart; the same 2 GB could come from a swap file, at the price of swapping
instead of evicting cache. New databases do not add memory: the dev database shares the same cache, which is why
the dev copy costs disk and not RAM.

Watch it with:

```sh
docker system df -v                            # images, their sizes and reclaimable space
docker stats --no-stream                       # per-container memory
du -sh /root/mongodb                           # both databases plus the journal
docker exec mongodb sh -c 'mongosh --quiet -u "$MONGO_INITDB_ROOT_USERNAME" \
  -p "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin \
  --eval "db.getSiblingDB(\"games_dev\").stats()"'
```

If space runs short, drop dev's own data first — `db.getSiblingDB("games_dev").dropDatabase()` — and
re-copy it later; nothing on dev is authoritative.

## Limitations

- **Nothing on dev is backed up.** The database is a copy; a lost dev database is a re-copy.
- **Dev logs and telemetry reach the production log stack.** The API and the web container keep
  `LOKI_HOST` pointing at the production Loki (there is no dev Loki), and the web build starts Faro
  with `NEXT_PUBLIC_FARO_APP_NAME=mooncellar-dev`. Nothing on the dev server is guaranteed to be
  absent from the production dashboards; filter by that Faro app name, and know that the API's log
  lines share the production `app` label.
- **Prometheus and Grafana do not scrape the dev containers.** They have no `prometheus` labels and
  no scrape job, so dev neither adds metrics nor trips production alerts.
- **The dev server's favicon, Open Graph and sitemap point at `dev.mooncellar.space`** — they come
  from `NEXT_PUBLIC_FRONT_URL`, which is why that value must be the dev host, not the production one.
- **A dev deploy never touches nginx.** If a change needs a new location, merge it to `main` first.
- **The dev containers are capped at 1 GB (frontend) and 768 MB (backend), and a cap is a kill, not
  a limit.** Reaching it ends the container with exit 137 and `docker logs` shows nothing after the
  last request; `docker inspect <name> --format '{{.State.OOMKilled}}'` is the proof. The host has
  no spare gigabyte to raise both caps at once — take it from the MongoDB cache first.
