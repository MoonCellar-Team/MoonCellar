# Steam integration

MoonCellar uses Steam in three independent ways:

- **Catalogue.** Each game is linked to its Steam app, with its achievement count.
- **Linked accounts.** A player links a Steam account in **Settings → Steam**; their library and
  achievement progress appear on their profile and on game cards.
- **Filters.** The Games page, Gauntlet and every list can keep only Steam games or games with
  Steam achievements.

Every call to Steam uses the `STEAM_API_KEY` of the API.

## Catalogue: Steam apps on games

Every game can carry `steam: { appId, name, updatedAt }`, its Steam app. `SteamGamesService` reads
the whole Steam games list (`IStoreService/GetAppList`, about 190,000 games, 50,000 per request).
It runs every Monday at 04:00 Moscow time, or by hand with `POST /steam/games/sync`. Each app is
handled as follows:

| Case | What happens |
|---|---|
| The game already has a Steam page (`externalPages`) or a Steam store link in `websites` | `steam` is filled from it |
| One game has the app's exact name, has PC among its platforms and no Steam page | Linked automatically, Steam page added |
| Several games share the name, or the only one is not on PC or has another Steam app | A `steam` conflict in the admin Conflicts tab |
| No game has the name | Nothing; the app is not imported as a new game |

A game can carry several Steam pages (an edition, an expansion or a re-release on its own app).
Every one of them counts as linked, and so does every `store.steampowered.com/app/<id>` link in
`websites` — VNDB can fill `externalPages` with a demo's app while IGDB's link to the real one
sits only in `websites`; `steam` takes the app whose name equals the game's, or the
first one still on Steam. Each run deletes the undecided conflicts of apps that turned out to be
linked already.

**Re-parsing the waiting conflicts.** `POST /conflicts/steam/reparse` (admin, or the Re-parse button
on the Conflicts tab) matches the catalogue as it stands against the apps still waiting for a
decision. The weekly run never does that — it skips every app that already has a conflict, whatever
its status — so a game created from another source's Skip never becomes a candidate on its own. The
pass runs under the sync's lock (`steam-games-sync`) and rewrites `candidates` and `reason` of the
waiting conflicts, keeping candidates an admin added by hand; decisions, skipped and postponed
conflicts are untouched. `POST /conflicts/reparse` does the same for every source that has such a
pass (Steam today). Both answer `202`; the Conflicts tab refreshes when `conflicts:reparsed`
arrives.

**Store page check.** After the weekly run, `verifyConflicts` reads the store page (`appdetails`)
of up to 1,000 undecided conflicts that were never checked, one every 1.6 seconds (the store API
allows about 200 requests per 5 minutes), and scores the candidates with the shared matcher
(`resolveMatch`, the IGDB profile): title, developers and publishers, release date, platforms and
description. What happens to each conflict:

| Store page says | Result |
|---|---|
| No page (`success: false`) — a hidden, legacy or bundle app | **Dismissed**: closed for good, the weekly run does not bring it back |
| `coming_soon` — not released yet | **Waits for release**: out of the queue, checked again after 30 days (`externalData.recheckAfter`) |
| The matcher is confident | Linked, data copied into empty fields, conflict removed |
| One candidate has the same title (or alternative name) and a shared company | Linked the same way, even when the dates differ or the title is short — a re-release on Steam |
| Anything else | Stays waiting, marked `externalData.verifiedAt` so it is not read again; its candidates keep the matcher's scores (title, companies, date, platforms) in place of the weekly run's title-only placeholder |

An admin can still match or skip a dismissed or postponed conflict by hand; it then goes through
the normal flow. Results are written every 50 conflicts
with a progress line in the log, so a stopped run keeps what it checked. A 429 from the store stops
the run. By hand: `POST /steam/games/verify?limit=&dryRun=true&all=true` (admin; `all` re-checks conflicts that were checked before); a dry run answers with
the counts and the first links it would make. The conflict card reads the same store page, so it
shows the release date, companies, platforms, description and cover (the 600×900 poster, the
header image when the app has none).

**Resolving a `steam` conflict**
- **Match** links the chosen games, adds their Steam page and fills every field the game still
  lacks from the store page: cover, description, release date, companies, platforms, genres,
  modes, screenshots, background and website (`fillFromStore` → `GamesService.fillEmptyFields`).
  A filled field is never replaced. The store page check does the same for the games it links.
- **Skip** adds the app as a new game, built from its store page (`appdetails`):
  - name, short description, developers and publishers, release date;
  - PC / Mac / Linux platforms;
  - genres and game modes mapped to the catalogue's names;
  - up to 10 screenshots;
  - the 600×900 library poster as the cover, or the header image when there is none;
  - the library hero art as the background.

  The game is saved like one added by hand (`isCustom`), so a later IGDB match only fills its
  empty fields. Undo new game on the conflict card deletes it again while nobody uses it.

## Catalogue: achievement counts

Every game with a Steam app id gets `steamAchievements: { appId, total, updatedAt }`, read from
`ISteamUserStats/GetSchemaForGame`. The game page shows it in the "Achievements" block with the
Steam logo, next to its RetroAchievements sets; the row opens the game's global achievements page
(`steamcommunity.com/stats/<appId>/achievements`) in a new tab.

| | |
|---|---|
| Schedule | Nightly at 03:30 Moscow time, up to 60,000 games, one request about every second |
| Order | Games never read, then counts older than 60 days |
| No achievements | `total: 0` (Steam answers `{"game":{}}` with 200 or 403, or 400 for an unknown app) |
| Failure | Nothing stored; 10 in a row stop the run |
| Manual | `POST /steam/achievements/sync?limit=`, `POST /steam/achievements/games/:gameId` (admin); the second is the "Parse Steam achievements" button in a game's Admin menu and on its edit page |

## Linked accounts

### Linking

1. **Sign in.** The settings section asks `GET /steam/account/login-url` for a Steam OpenID 2.0
   sign-in URL. Its `return_to` is `<FRONT_URL>/user/<name>/settings`, and the browser is sent
   there.
2. **Return.** Steam redirects back to the settings page with `openid.*` query parameters.
   `SteamAccount` removes them from the URL (`history.replaceState`) and posts them to
   `POST /steam/account/link`.
3. **Verify.** The API checks the assertion: `id_res`, Steam's endpoint, the exact `return_to`
   for that user, and a `https://steamcommunity.com/openid/id/<SteamID64>` claimed id. It then
   asks Steam to confirm the assertion with `openid.mode=check_authentication`. Only an
   `is_valid:true` answer links the account.
4. **Import.** The library is read and matched in the same request (next section).

**Update library** calls `POST /steam/account/sync`, which repeats the import. **Unlink** calls
`DELETE /steam/account`, which removes `user.steam` and the stored library.

### Library

`IPlayerService/GetOwnedGames` returns the owned apps, most played first. Each app is matched to a
catalogue game, in this order:

1. **Steam entries in `externalPages`.** An edition or a remaster can carry several.
2. **IGDB `external_games`** (`external_game_source = 1`), matched by `igdb.gameId`.
3. **Steam name.** The name is normalised with `normalizeTitle` and compared to `nameNormalized`.
   It counts only when exactly one catalogue game has that name. This finds a delisted game IGDB
   never linked to Steam, and leaves out a remake that shares its title with the original.

IGDB gives an edition the Steam id of its base game: "Hell is Us" and "Hell is Us: Deluxe Edition"
share one store page. So steps 1 and 2 can find several games for one app, and
`pickSteamCandidate` then prefers:
- the game whose name equals the Steam name — the store name in a candidate's `steam.name` when
  one carries it, else the library's. The library can keep an app's old name: app 35720 is
  "Trine 2" there and "Trine 2: Complete Story" in the store;
- then a game without `versionTitle`;
- then a "Main Game".

The matched games are stored in the `steamlibraries` collection, one document per user:
`{ userId, games: [{ appId, gameId, playtime, lastPlayed }], syncedAt }`, with `lastPlayed` in
Unix seconds from `rtime_last_played` (0 when never launched; missing in libraries imported before
the field existed until their next import). They are kept out of the user
document, so the library does not travel with every user response. The import's response
reports `matchedCount` of `ownedCount`. It also lists the rest in `unmatched`; the settings
section opens them from a button as a searchable menu of links to their store pages.

The library is read again nightly at 05:15 Moscow time for every linked account
(`SteamAccountService.syncAllCron`), followed by its achievement progress.

Libraries used to be imported as a custom list named "Steam library" (`source: "steam"`). Every
import now deletes that list (`deleteSourceList`). The nightly run therefore removes the old
lists within a day of a deploy. Until an account's first import under the new scheme, `POST /steam/library` builds its
library from that old list and the stored achievement progress, without playtime.

### Achievement progress

| | |
|---|---|
| Source | `IPlayerService/GetTopAchievementsForGames` (100 apps per request); `GetPlayerAchievements` for the date a game was fully completed |
| When | After every library import |
| Stored | `user.steam.achievements`: games with at least one unlocked achievement, with their catalogue game when it matched |
| Playthroughs | Opt-in toggle in Settings (`steamSyncPlaythroughs`): a mastered game (every achievement unlocked) gets a Completed + Mastered playthrough on PC. A game the user already has a playthrough of is left alone, and a deleted automatic playthrough is not added again (`steamIgnoredApps`) |

### Where it shows

- **Profile → Steam tab** (`UserSteamGames`, `POST /steam/library`).
  - **Games:** every library game in the catalogue, 48 per page. Each has a badge — "Mastered"
    with the date, "34 / 51" with the percentage, or a muted "0 / 51" or "No achievements" — and
    always its playtime ("Not played" when it has neither). The cards, badges and text lines sit
    on a subgrid, so every card of a row stays aligned.
  - **Sort:** Achievements (default: mastered first, newest first, then by progress, games
    without achievements last in either direction), Playtime, Last played, Name, Release date or
    Rating. Steam has no public field for the date a game was added to a library, so there is no
    sort by it.
  - **Filters:** the catalogue filters from the left "Filters" menu. Sort and filters live in
    the URL (`sort`, `order` and the `/games` filter params).
- **Profile → main tab.** A two-row Steam block, in the default order.
- **Game cards.** Every game with Steam achievements shows a Steam logo in the bottom-right
  corner, as every game with an RA set shows the medal: yellow when the viewer mastered it, grey
  otherwise. The viewer's progress is found by the game, then by its Steam app, so a base game and
  its edition on one app both show it. It opens `GameSteamPopover`: the viewer's unlocked count and a progress bar when they
  have progress, or the game's achievement count when they have none (with a hint to link Steam
  when no account is linked), and buttons to the achievements page (the viewer's own, or Steam's
  global one) and the store page.
- **Settings.** Counts and the playthrough toggle.

## Filters

Under "Filters" on the Games page, in Gauntlet, on lists and on the Steam tab:

- **Achievements** is a dropdown, `achievements` in the URL and in `GetGamesRequestSchema`:

  | Option | Value | Keeps |
  |---|---|---|
  | All games | — | every game |
  | Steam | `steam` | games with `steamAchievements.total > 0` |
  | RetroAchievements | `ra` | games with at least one RA set |
  | Both | `both` | games with both |
  | Either | `any` | games with either |

  It replaced the two toggles `isOnlyWithAchievements` and `isOnlyWithSteamAchievements`. Both
  are still read, so old links and saved filters keep working: the site turns them into
  `achievements` when it parses a URL, and the API maps them when `achievements` is absent
  (`gamesFilters`).
- **Steam games** is a toggle, `isOnlySteam`: games with a Steam store page
  (`externalPages.name: "Steam"`).

## Rules

- The Steam profile must show **Game details** publicly. Otherwise Steam answers an empty
  `response`, and the import refuses with 422.
- A Steam account can be linked to one MoonCellar profile only (unique `steam.steamId`).
- Without `STEAM_API_KEY` the import answers 503. Signing in still works, but nothing is linked,
  because the link imports in the same request.

## Endpoints

| Method | Path | Does |
|---|---|---|
| `GET` | `/steam/account/login-url` | Steam sign-in URL that returns to the viewer's settings |
| `POST` | `/steam/account/link` | Verify the sign-in, link the account, import the library |
| `POST` | `/steam/account/sync` | Import the linked library again |
| `POST` | `/steam/account/playthroughs/sync` | Create playthroughs for mastered games now |
| `DELETE` | `/steam/account` | Unlink and delete the stored library |
| `POST` | `/steam/library` | A user's library games with progress, sorted and filtered (public) |
| `POST` | `/steam/games/sync` | Link Steam apps to catalogue games (admin) |
| `POST` | `/steam/games/verify` | Check undecided conflicts against the store page (admin) |
| `POST` | `/steam/achievements/sync` | Read achievement counts (admin) |
| `POST` | `/steam/achievements/games/:gameId` | Read one game's achievement count (admin) |

The `/steam/account` endpoints need the session cookie and the `x-user-id` header
(`UserIdGuard`).
