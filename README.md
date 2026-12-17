<h1 align="center">🌙 MoonCellar</h1>

<p align="center">
  A game tracking database — catalogue your backlog, log playthroughs, rate what you finished,<br>
  and let a wheel of fortune pick what you play next.
</p>

<p align="center">
  <a href="https://mooncellar.space"><b>Live site</b></a> ·
  <a href="https://api.mooncellar.space/api"><b>API docs</b></a> ·
  <a href="https://docs.mooncellar.space"><b>Documentation</b></a> ·
  <a href="https://storybook.mooncellar.space"><b>Storybook</b></a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Next.js-16-000000?style=flat-square&logo=nextdotjs&logoColor=white" alt="Next.js 16">
  <img src="https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black" alt="React 19">
  <img src="https://img.shields.io/badge/NestJS-11-E0234E?style=flat-square&logo=nestjs&logoColor=white" alt="NestJS 11">
  <img src="https://img.shields.io/badge/TypeScript-5.9-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript">
  <img src="https://img.shields.io/badge/MongoDB-8-47A248?style=flat-square&logo=mongodb&logoColor=white" alt="MongoDB">
  <img src="https://img.shields.io/badge/Bun-1.3-000000?style=flat-square&logo=bun&logoColor=white" alt="Bun">
  <img src="https://img.shields.io/badge/license-source--available-blue?style=flat-square" alt="Source-available">
</p>

---

## Workspaces

One repository, one lockfile, four workspaces. Everything is installed and run from the root
with `bun --filter`.

| Workspace          | Package name          | What it is                                                                                                                                                                       |
| ------------------ | --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web`         | `web`                 | Next.js 16 App Router frontend — the site itself                                                                                                                                 |
| `apps/api`         | `api`                 | NestJS 11 service — catalogue, users, scheduled ingestion                                                                                                                        |
| `apps/game`        | `game`                | NestJS 11 service — online features of the game ports (leaderboards, sign-in); see [docs/game-service.md](docs/game-service.md) and [docs/game-sign-in.md](docs/game-sign-in.md) |
| `packages/schemas` | `@mooncellar/schemas` | Zod schemas shared by both: one definition, no copies                                                                                                                            |
| `infra/`           | —                     | docker-compose stack: MongoDB, Loki, Grafana, Alloy, Prometheus, SearXNG; host nginx config                                                                                      |

```
MoonCellar/
├── apps/
│   ├── web/          # Next.js — see the frontend section below
│   ├── api/          # NestJS — see the backend section below
│   └── game/         # NestJS — online service of the game ports
├── packages/
│   └── schemas/      # @mooncellar/schemas — request/response contracts
├── infra/            # docker-compose.yml + grafana, monitoring, nginx, prometheus, searxng configs
├── docs/
└── package.json      # workspaces, catalog, shared tooling
```

---

## Documentation and Storybook

| Site          | Hosted                                                           | Local                           | What it holds                                                                                                 |
| ------------- | ---------------------------------------------------------------- | ------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Documentation | [docs.mooncellar.space](https://docs.mooncellar.space)           | `bun run docs` → port 4333      | The user guides in `docs/help/` and the licence page; engineering notes stay in `docs/` and are not published |
| Storybook     | [storybook.mooncellar.space](https://storybook.mooncellar.space) | `bun run storybook` → port 4222 | Every shared UI component of `apps/web` in each of its states                                                 |

Rules for working in the code live next to it, in the `CLAUDE.md` files: the repository root,
each app, every shared UI component and every page.

---

## Architecture

```mermaid
flowchart LR
    B["Browser"] --> N["apps/web<br/>Next.js 16 · App Router · RSC"]
    N -->|"REST, httpOnly cookies"| A["apps/api<br/>NestJS :3228"]
    S["packages/schemas<br/>zod"] -.->|"types + parsing"| N
    S -.->|"DTOs via createZodDto"| A
    N -->|"REST, no cookies"| GS["apps/game<br/>NestJS :3229"]
    GS -->|"sign-in, token checks"| A
    A --> M[("MongoDB")]
    GS --> M
    A --> S3[("S3 · user uploads")]
    IG["IGDB"] -.->|"cron sync"| A
    RA["RetroAchievements"] -.->|"cron sync"| A
    HL["HowLongToBeat"] -.->|"cron sync"| A
    N -->|"Faro web SDK"| A
    A -->|"pino"| LK[("Loki")]
    A -->|"/metrics"| PR[("Prometheus")]
    LK --> G["Grafana"]
    PR --> G
```

---

## Running the monorepo locally

### Prerequisites

- [Bun](https://bun.sh) **1.4.4+** — the only supported package manager here. `npm install` is
  not used in this project and `package-lock.json` must never be committed.
- Docker or Podman with Compose, for MongoDB and the observability stack.

```bash
curl -fsSL https://bun.sh/install | bash   # if bun is not installed yet
bun --version                              # expect 1.4.4 or newer
```

### First run

```bash
# 1. Clone
git clone git@github.com:MoonCellar-Team/MoonCellar.git
cd MoonCellar

# 2. Install every workspace at once — a single root node_modules and bun.lock
bun install

# 3. Environment: each app reads its own .env
cp apps/web/.env.example apps/web/.env
cp apps/api/.env.example apps/api/.env
cp apps/game/.env.example apps/game/.env
#    then fill in the values — see the per-app tables below

# 4. Infrastructure: MongoDB, Loki, Grafana, Alloy, SearXNG
docker compose -f infra/docker-compose.yml up -d
#    Prometheus sits behind a profile and starts only when asked:
docker compose -f infra/docker-compose.yml --profile monitoring up -d

# 5. Run everything in watch mode
bun run dev
```

`bun run dev` starts all three watchers in parallel in a single terminal — it is `dev:api`,
`dev:web` and `dev:game` backgrounded together. Nothing has to be built first: the API and the
game service run their TypeScript source on Bun, and every app reads `@mooncellar/schemas` straight
from its `src`.

The site reaches the local game service only when `apps/web/.env` sets `NEXT_PUBLIC_GAME_URL` and
`INTERNAL_GAME_URL` to `http://localhost:3229`, as `.env.example` does. Without them it falls back
to `https://game.mooncellar.space`, whose CORS admits only `https://mooncellar.space`: the port
achievements still render from the server, but their icons stay empty and the profile shows no
ports.

### Running the modules separately

One terminal per workspace. Use this when you want readable logs per process, a debugger
attached to just one of them, or only part of the stack running.

```bash
# terminal 1 — API on :3228, Swagger at :3228/api
bun --filter api start:dev                 # bun --watch; needs MongoDB from the compose stack

# terminal 2 — frontend on :3000
bun --filter web dev                       # needs the API up: pages fetch it while rendering

# terminal 3 — game service on :3229, Swagger at :3229/api
bun --filter game start:dev                # bun --watch; same MongoDB, its own `game` database
```

The root aliases run exactly these three: `bun run dev:api`, `bun run dev:web`,
`bun run dev:game`.

Two things that are easy to get wrong here:

- **The API's and the game service's script is `start:dev`, not `dev`.** Neither `apps/api` nor
  `apps/game` has a `dev` script at all, which is why the root aliases spell the name out.
- **Never start them with `bun --filter '*' dev`.** The glob skips `apps/api` and `apps/game` in
  silence, because they have no script by that name. `build` and `lint` may keep
  `--filter '*'`: those scripts terminate, and there the dependency ordering is exactly what is
  wanted.

### Services and ports

| Service                | URL                                       | Comes from                    |
| ---------------------- | ----------------------------------------- | ----------------------------- |
| Frontend (dev)         | http://localhost:3000                     | `bun --filter web dev`        |
| Frontend (built)       | http://localhost:3111                     | `bun --filter web start`      |
| API + Swagger          | http://localhost:3228/api                 | `bun --filter api start:dev`  |
| Game service + Swagger | http://localhost:3229/api                 | `bun --filter game start:dev` |
| MongoDB                | mongodb://localhost:27017                 | compose                       |
| Grafana                | http://localhost:3001 (`admin` / `admin`) | compose                       |
| Loki                   | http://localhost:3100                     | compose                       |
| Alloy (Faro receiver)  | http://localhost:12347                    | compose                       |
| SearXNG                | http://localhost:8891                     | compose                       |
| Prometheus             | http://localhost:9090                     | compose, `monitoring` profile |

### Root commands

| Command                                | Effect                                                                                                                                                                          |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `bun install`                          | Installs all workspaces into one hoisted `node_modules`                                                                                                                         |
| `bun install --filter './apps/api...'` | Installs one app and its workspace dependencies only                                                                                                                            |
| `bun run dev`                          | Runs the API, web and game service watchers in one terminal                                                                                                                     |
| `bun run dev:api`                      | `api start:dev` only — Bun watch mode on :3228                                                                                                                                  |
| `bun run dev:web`                      | `web dev` only — Next.js on :3000                                                                                                                                               |
| `bun run dev:game`                     | `game start:dev` only — Bun watch mode on :3229                                                                                                                                 |
| `bun run build`                        | `build` in every workspace — the Next.js build, and a type check plus preview boot for the API                                                                                  |
| `bun run lint`                         | `lint` in every workspace                                                                                                                                                       |
| `bun run mongo [dev\|main]`            | Opens a background SSH tunnel to the production MongoDB on `localhost:27017`; `dev` (default) selects `games_dev`, `main` selects `games` — see _Reaching a production service_ |
| `bun run mongo:stop`                   | Closes it                                                                                                                                                                       |
| `bun run format:check`                 | Prettier over the whole repo                                                                                                                                                    |
| `bun --filter web <script>`            | Runs a script in one workspace                                                                                                                                                  |
| `bun add <pkg> --filter web`           | Adds a dependency to one workspace, never to the root                                                                                                                           |
| `bun add -d <pkg>`                     | Adds shared tooling to the root workspace                                                                                                                                       |

Dependency versions shared by both apps (zod, typescript, eslint, prettier, `@types/node`) are
pinned once in the root `catalog` — bump them there, not in the app manifests. Two copies of
zod in the tree break type inference across the schemas package, so `zod` must resolve to a
single version.

---

<details>
<summary><b>🖥️ Frontend — <code>apps/web</code></b></summary>

<br>

Next.js 16 App Router application. All domain data comes from `apps/api`; the frontend owns
rendering, routing, and a handful of route handlers (geo lookup, image proxy, log forwarding).

### What it does

**Tracking.** Mark games as playing, completed, dropped or wishlisted; log individual
playthroughs; rate titles and keep a personal activity log.

**Catalogue.** Search and filter across a games database synced from IGDB — by platform,
genre, release year and more. Long result sets are windowed with `react-virtualized`, so
scrolling stays smooth on lists that would otherwise choke the DOM.

**Gauntlet.** A wheel of fortune that picks a game for you out of the filtered set — the
feature the project was originally built for. Filters are applied before the spin, so the
result is always something you'd actually play.

**Saved presets.** Filter combinations can be stored per user and reused.

**Social.** Follow other users and see their profiles, statuses and ratings.

**RetroAchievements.** Link a RetroAchievements account to pull achievements and progress
into the profile.

**Completion times.** Estimated playtimes sourced from HowLongToBeat.

**Admin panel.** A separate area for moderating games in the database.

### Code structure

Feature-Sliced Design — layers are ordered by how much they're allowed to know about each
other, and imports only ever point downwards.

```
apps/web/src/
├── app/                    # Next.js App Router — routes only, no logic
│   ├── games/[slug]/       #   catalogue and game pages
│   ├── gauntlet/           #   wheel of fortune
│   ├── user/[name]/        #   profiles
│   ├── admin/              #   moderation area
│   └── api/                #   route handlers: geo, image-proxy, logs
└── lib/
    ├── app/                # global styles, CSS variable scale, providers
    ├── pages/              # page-level composition
    ├── widgets/            # self-contained blocks (wheel container, main sections)
    ├── features/           # user-facing behaviour (wheel options, game actions)
    ├── entities/           # domain models (game)
    └── shared/             # ui kit, api clients, zustand stores, hooks
```

**State.** Zustand, split by concern rather than one global store: `auth`, `user`, `games`,
`filters`, `playthroughs`, `wheel`, `states`, `settings`, `geo`, `expand`, `common`.

**Design system.** All colors, radii, spacing and borders come from CSS variables declared in
`src/lib/app/styles/vars/` — no hardcoded values in components. Structural wrappers step down
one radius level per nesting depth (`--radius-x5` → `x4` → `x3`). Shared primitives (`Box`,
`Scrollbar`, `RowsModal`, `DatePicker`, `Svg`) are the only sanctioned way to build layout,
scrolling areas, modals, date fields and icons. The full set of rules lives in
[`apps/web/CLAUDE.md`](apps/web/CLAUDE.md).

**Server rendering.** The site's value in search is its ~10 000 game pages, so every change
must keep page content in the server-rendered HTML — see [`docs/seo.md`](docs/seo.md).

<details>
<summary>Tech stack</summary>

| Area               | Tools                                                                      |
| ------------------ | -------------------------------------------------------------------------- |
| Framework          | Next.js 16 (App Router, Turbopack), React 19                               |
| Language           | TypeScript 5.9                                                             |
| State              | Zustand 5                                                                  |
| Forms & validation | React Hook Form, zod 4 (`@mooncellar/schemas`)                             |
| Styling            | Sass, CSS custom properties, CSS Modules                                   |
| Data fetching      | TanStack Query, axios with interceptors (token refresh, error reporting)   |
| Performance        | `react-virtualized`, `use-debounce`, `react-resize-detector`, `react-scan` |
| Observability      | `@grafana/faro-web-sdk` → Grafana Alloy → Loki                             |
| Geo                | `maxmind` (GeoIP country lookup)                                           |

</details>

<details>
<summary>Environment — <code>apps/web/.env</code></summary>

| Variable                    | Purpose                                                                                    |
| --------------------------- | ------------------------------------------------------------------------------------------ |
| `NEXT_PUBLIC_API_URL`       | Public URL of the API (`http://localhost:3228` in dev)                                     |
| `INTERNAL_API_URL`          | API URL used from server components and route handlers                                     |
| `NEXT_PUBLIC_GAME_URL`      | Public URL of the game service (`http://localhost:3229` in dev; unset, the production one) |
| `INTERNAL_GAME_URL`         | Game service URL used from server components                                               |
| `NEXT_PUBLIC_FRONT_URL`     | Public URL of this app — canonical links, SEO                                              |
| `NEXT_PUBLIC_S3_HOST`       | S3 / CDN host for user uploads                                                             |
| `NEXT_PUBLIC_LOKI_HOST`     | Loki endpoint for the `/api/logs` handler                                                  |
| `NEXT_PUBLIC_CORS_SERVER`   | Origin sent as CORS credentials target                                                     |
| `NEXT_PUBLIC_APP_VERSION`   | Version tag attached to Faro telemetry                                                     |
| `NEXT_PUBLIC_FARO_APP_NAME` | App name in Grafana Faro                                                                   |
| `GEOIP_DB_PATH`             | Path to the GeoLite2 country database                                                      |
| `GEO_BLOCK_COUNTRIES`       | Comma-separated country codes to block                                                     |

</details>

<details>
<summary>Scripts</summary>

```bash
bun --filter web dev            # dev server on :3000
bun --filter web build          # production build
bun --filter web start          # serve the build on :3111
bun --filter web lint           # eslint (max 10 warnings)
bun --filter web lint:fix       # eslint --fix
bun --filter web check:layout   # drives Chrome via playwright-core, fails on page overflow
bun --filter web sync:tokens    # regenerates the design tokens inside docs/mockups
bun --filter web check:tokens   # same read, exits 1 when a mockup is out of date
```

`check:layout` needs a running `bun --filter web start`; set `CHROME_PATH` if Chrome is not on
the default channel.

</details>

<details>
<summary>Error reporting</summary>

Errors don't just land in the browser console:

- route-level and global `error.tsx` / `global-error.tsx` boundaries forward failures to Loki
- the axios interceptor reports failed requests with URL, method and status code, including
  failures of the token refresh itself
- `window.onerror`, `unhandledrejection` and failed asset loads are captured globally

See [`apps/web/LOGGING.md`](apps/web/LOGGING.md) for the wiring.

</details>

</details>

---

<details>
<summary><b>⚙️ Backend — <code>apps/api</code></b></summary>

<br>

NestJS 11 service that owns the games catalogue, user progress, and the scheduled jobs that
keep the data fresh. Swagger UI is served at `/api`, generated from the same zod schemas the
frontend parses with, and annotated with cookie auth (`accessMoonToken`).

### Modules

| Module     | Responsibility                                                                                                      |
| ---------- | ------------------------------------------------------------------------------------------------------------------- |
| `auth`     | Sign-up, login, refresh, logout. JWT access + refresh tokens as httpOnly cookies; passport local and JWT strategies |
| `roles`    | Role-based access control                                                                                           |
| `user`     | Profile, ratings, activity logs, saved filter presets, followings, avatar uploads to S3                             |
| `games`    | Games catalogue, platforms, playthroughs, HowLongToBeat completion times                                            |
| `igdb`     | IGDB catalogue ingestion — the source of truth for game metadata                                                    |
| `retroach` | RetroAchievements integration: consoles, achievements, per-user progress                                            |
| `steam`    | Steam integration                                                                                                   |
| `admin`    | Moderation endpoints for the catalogue                                                                              |
| `metrics`  | Prometheus HTTP, business and MongoDB metrics                                                                       |
| `logger`   | Structured logging via pino, shipped to Loki                                                                        |
| `faro`     | Collector endpoint for frontend telemetry (Grafana Faro)                                                            |
| `indexnow` | IndexNow pings so new game pages and news posts get indexed by search engines                                       |

### Data model

MongoDB via Mongoose — `game`, `platform`, `playthroughs`, `sync-state`, `user`, `user-logs`,
`user-ratings`, `role`, plus `retroach` and `console` for the RetroAchievements side.

`sync-state` is what makes the ingestion jobs restartable: each source stores its own
checkpoint, so a sync resumes from the last processed `updated_at` instead of re-walking the
whole upstream catalogue.

<details>
<summary>Scheduled ingestion</summary>

Three cron jobs keep the catalogue current. Each one is **checkpointed** (progress persisted
per source), **single-flight** (a guard skips the tick if the previous run is still going),
**rate-limit aware** (bounded concurrency and inter-batch delays, tuned per upstream) and
**instrumented** (duration and record counts reported under a per-job correlation context).

| Job                    | Source                | What it pulls                              |
| ---------------------- | --------------------- | ------------------------------------------ |
| `igdb-games-sync`      | IGDB (Twitch OAuth)   | Game metadata, releases, platforms, genres |
| RetroAchievements sync | RetroAchievements API | Consoles, achievements, user progress      |
| HowLongToBeat sync     | HowLongToBeat         | Completion time estimates                  |

</details>

<details>
<summary>Observability</summary>

**Logs.** `nestjs-pino` for structured JSON logs, shipped to Loki via `pino-loki`. Cron runs
execute inside a log context so every line from a single sync can be traced together.

**Metrics.** A Prometheus endpoint exposing HTTP request duration and counters (labelled by
`method`, `route`, `status_code`), sync duration per job, games added/updated by source, user
registrations, achievements processed, and MongoDB command metrics. The endpoint is
token-guarded (`METRICS_TOKEN`) and can be switched off with `PROMETHEUS_ENABLED`.

**Frontend telemetry.** The `faro` module receives browser-side errors and web vitals from
`apps/web` and forwards them into the same Grafana stack.

**Dashboards.** Grafana provisioning lives in `infra/grafana/provisioning`, Prometheus scrape
config in `infra/prometheus/`, and the Alloy receiver config in `infra/monitoring/faro.alloy`.

</details>

<details>
<summary>Environment — <code>apps/api/.env</code></summary>

| Variable                                                                                                                                     | Purpose                                                                                                                                     |
| -------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `MONGO_CONNECTION_STRING`                                                                                                                    | MongoDB connection string (database `games`)                                                                                                |
| `JWT_SECRET` / `JWT_EXPIRE`                                                                                                                  | Signing key and lifetime for access and refresh tokens                                                                                      |
| `FRONT_URL`                                                                                                                                  | Public frontend URL — CORS, links in generated content                                                                                      |
| `LOCAL_CONNECTION`                                                                                                                           | Extra comma-separated origins allowed by CORS in dev                                                                                        |
| `TWITCH_CLIENT_ID` / `TWITCH_CLIENT_SECRET`                                                                                                  | IGDB API credentials (IGDB authenticates via Twitch)                                                                                        |
| `RETROACHIEVEMENTS_API_KEY`                                                                                                                  | RetroAchievements API key                                                                                                                   |
| `S3_ID`, `S3_KEY`, `S3_ENDPOINT`, `S3_BUCKET`, `S3_CDN_URL`, `S3_FORCE_PATH_STYLE`, `S3_SKIP_ACL`, `S3_SHARDED_LAYOUT`, `S3_LEGACY_CDN_URLS` | Object storage: DigitalOcean Spaces by default, or Google Drive through the rclone gateway ([docs/storage-drive.md](docs/storage-drive.md)) |
| `LOKI_HOST`                                                                                                                                  | Loki endpoint for log shipping                                                                                                              |
| `FARO_COLLECTOR_URL`                                                                                                                         | Grafana Alloy / Faro collector endpoint                                                                                                     |
| `PROMETHEUS_ENABLED`                                                                                                                         | Toggle the metrics endpoint                                                                                                                 |
| `METRICS_TOKEN`                                                                                                                              | Bearer token guarding `/metrics`                                                                                                            |
| `INDEXNOW_KEY`                                                                                                                               | IndexNow key for search engine submission                                                                                                   |
| `SEARXNG_URL`, `API_BASE_URL`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`                                                                               | Used by the `game-adder` MCP server                                                                                                         |

</details>

<details>
<summary>Scripts</summary>

```bash
bun --filter api start:dev      # bun --watch on :3228
bun --filter api start          # run the source once, as the container does
bun --filter api build          # type check + preview boot — Bun runs the source
bun --filter api lint           # eslint
bun --filter api test           # unit tests (jest + automock)
bun --filter api test:e2e       # e2e tests (supertest)
bun --filter api test:cov       # coverage
```

</details>

</details>

---

<details>
<summary><b>📐 Shared contracts — <code>packages/schemas</code></b></summary>

<br>

Every request and response shape is a zod schema, defined once and consumed by both apps:

- **`apps/api`** — `createZodDto` (nestjs-zod) turns each schema into a NestJS DTO, a global
  `ZodValidationPipe` enforces it, and the same schemas feed the OpenAPI document, so Swagger
  never drifts from the actual validation rules.
- **`apps/web`** — the same schemas type the API client and parse responses.

```
packages/schemas/src/
├── characters.schema.ts        ├── ra.schema.ts
├── files.schema.ts             ├── role.schema.ts
├── game-followings-status.ts   ├── user.schema.ts
├── game-stats.schema.ts        ├── user-logs.schema.ts
├── games.schema.ts             ├── user-ratings.schema.ts
├── platforms.schema.ts         ├── utils.ts
├── playthroughs.schema.ts      └── index.ts
```

The package ships its TypeScript source and has no build step: Bun runs it inside the API,
Turbopack compiles it like any other workspace package, and the API's jest tests transform it
with ts-jest.

```bash
bun --filter '@mooncellar/schemas' typecheck
bun --filter '@mooncellar/schemas' test
```

`zod` is a peer dependency resolved from the root catalog — a second copy in the tree silently
breaks type inference and `instanceof` checks across package boundaries.

IGDB response shapes (`igdb.schema.ts`) stay in `apps/web`: they describe an upstream API the
frontend reads directly and are not part of the contract between the two apps.

</details>

---

<details>
<summary><b>🐳 Infrastructure and deployment — <code>infra/</code></b></summary>

<br>

`infra/docker-compose.yml` is the **local** stack: MongoDB, Loki, Grafana, Alloy and SearXNG,
with Prometheus behind the `monitoring` profile. Config files live next to it —
`grafana/provisioning`, `prometheus/prometheus.yml`, `monitoring/faro.alloy`, `searxng/`.

`infra/docker-compose.prod.yml` is the **production** stack, deployed by the workflow whenever
`infra/**` changes. Same services minus SearXNG, every one of them `restart: always`, all on the
external `mooncellar` network the app containers join — so nothing but Grafana
(`127.0.0.1:3001`) publishes a port, and the apps reach `mongodb`, `loki` and `alloy` by name.
It also carries the `rclone-s3` and `rclone-http` containers for the optional Google Drive
storage described in [`docs/storage-drive.md`](docs/storage-drive.md).
Credentials come from `infra/.env`, written from the `HOST_ENV_INFRA` secret; the local file's
`admin`/`admin` defaults never leave a developer machine.

```bash
docker compose -f infra/docker-compose.yml up -d
docker compose -f infra/docker-compose.yml --profile monitoring up -d
docker compose -f infra/docker-compose.yml down
docker compose -f infra/docker-compose.yml logs -f mongodb
```

### Reaching a production service

Nothing on the production host is published to the internet except the two app ports, which sit
behind nginx. MongoDB and Grafana are bound to `127.0.0.1` on the server, so they are reachable
only from the server itself — or through an SSH tunnel, which is what forwards a local port to
one on the far end:

```bash
ssh -L <local port>:localhost:<remote port> <user>@<host>
```

The connection stays open for as long as the SSH session does; use the tunnel from a second
terminal, and close the session to take it down. MongoDB has a shortcut:

```bash
bun run mongo          # dev (default), database games_dev
bun run mongo main     # production, database games
mongosh "mongodb://<user>:<password>@localhost:27017/games_dev?authSource=admin"
bun run mongo:stop
```

The tunnel is the same for both targets; the argument only picks the database printed with the
connection string (`dev` → `games_dev`, `main` → `games`).

`-f -N` puts that session in the background — no shell, no terminal to keep open — so it is not
tied to the window it was started from and `mongo:stop` is how it goes away
(`pkill` on the forwarding pattern). It is still an ordinary SSH session, not a service: it dies
with the network and with a laptop going to sleep, and whatever was connected through it drops
at that moment. `ServerAliveInterval=30` keeps an idle one from being discarded by a NAT and
makes a dead one fail in about a minute and a half instead of hanging.

`ExitOnForwardFailure=yes` is what makes a busy local port an error. Without it `ssh` reports
`bind: Address already in use`, backgrounds itself anyway and sits there forwarding nothing —
the tunnel looks up and is not, which is the trap worth knowing about when the development
stack already holds 27017.

Nothing on the server depends on any of this: the API talks to `mongodb:27017` over the
container network and never goes through the host.

Grafana is the same mechanism on another port — `ssh -L 3000:localhost:3000 root@<host>`, then
http://localhost:3000. So is anything else that binds to loopback there: Prometheus, Loki, a
container you published by hand while debugging.

**The local port has to be free.** The development stack publishes 27017 and 3100 itself, and
`ssh` fails with `bind: Address already in use` while still opening the shell, so the tunnel
looks up and is not. Stop the local service, or forward to a different port
(`-L 27018:localhost:27017`) and connect to that one.

This is also the only way in for a GUI client: point Compass or a Grafana browser tab at
`localhost`, never at the server's public address — there is nothing listening on it.

### Container images

Each app has its own Dockerfile, but both build from the **repository root** as context, so the
root lockfile and the shared package are available:

```bash
docker build -f apps/web/Dockerfile -t mooncellar-frontend:latest .
docker build -f apps/api/Dockerfile -t mooncellar-backend:latest .
```

The documentation and Storybook are static sites served by nginx from one shared
`static.Dockerfile`, told what to build through build arguments:

```bash
docker build -f static.Dockerfile --build-arg BUILD="bun run docs:build" \
  --build-arg OUT=docs/.vitepress/dist --build-arg PORT=4333 -t mooncellar-docs:latest .
docker build -f static.Dockerfile --build-arg BUILD="bun --filter web build-storybook" \
  --build-arg OUT=apps/web/storybook-static --build-arg PORT=4222 -t mooncellar-storybook:latest .
```

### CI/CD

One workflow, `.github/workflows/ci.yml`, with three jobs:

| Job       | What it does                                                                                                                    |
| --------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `changes` | Decides which targets a push touched — `apps/web/**`, `apps/api/**`, `packages/**`, `docs/**`, `infra/**` or the root manifests |
| `lint`    | Installs once and lints every workspace, on every push and pull request                                                         |
| `deploy`  | On `main` only, and only for the apps — or the infrastructure — `changes` marked                                                |

The deploy job builds just the changed images, packs them into a single archive (both share the
`oven/bun` base layer, so one archive is smaller than two), copies it over in one transfer and
replaces only the containers it rebuilt — one SSH session for both apps. The host runs root
Docker: each app is a `docker run -d --restart always` container named `mooncellar-frontend`,
`mooncellar-backend`, `mooncellar-docs` or `mooncellar-storybook`, with no `run.sh` and no systemd unit of its own. Each app's environment
file comes from its own secret: `HOST_ENV_WEB` and `HOST_ENV_API`.

An infra deploy also installs `infra/nginx/mooncellar.conf` as the host's nginx site
configuration, issues certificates for every `server_name` in it, and reloads nginx after
`nginx -t` passes.

Every secret the pipeline needs, the contents of both `HOST_ENV_*` files and a checklist for
the first deploy are documented in [`docs/deploy-env.md`](docs/deploy-env.md).

Commits follow Conventional Commits, enforced locally by commitlint and husky from the
repository root.

</details>

---

## License

Source-available, not open source. The code may be read, forked and improved by pull request;
deploying it, hosting it or reusing it elsewhere is not permitted. Using the official site at
[mooncellar.space](https://mooncellar.space) is not restricted by the licence at all.

See [`LICENSE`](LICENSE), the [contribution terms](CONTRIBUTING.md), and
[what the licence means in practice](docs/license.md).
