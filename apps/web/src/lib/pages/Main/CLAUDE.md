# MainPage

The home page: banner with the pitch, three figures and three top-rated covers, a release calendar
of upcoming games marked with the moon of each release night, the latest releases, four blocks
telling what the site does with Steam, VNDB, the Gauntlet and RetroAchievements, and the genre,
theme and platform hubs as picture cards. Public, and an SEO entry point.

## Routes

- `/` — `src/app/page.tsx`.
- `export const dynamic = "force-dynamic"`: rendered per request — the top-rated covers are a
  random pick, and the calendar counts days from the request time (`now`, taken in the route
  with `new Date().getTime()`).
- Static metadata: `title: { absolute: MAIN_PAGE_META_TITLE }` (the `%s | MoonCellar` template
  does not apply to the root), `MAIN_PAGE_DESCRIPTION`, own keywords, canonical `/`.
- `MainPage.constants.ts` holds the page's copy and is re-exported from `index.ts`; the route
  imports the file directly.

## Data

All fetched in the route and passed as props; nothing is fetched on the client.

- `getGames()` in parallel: `gamesApi.getTopRatedRandom`,
  `getUpcomingReleases({ months: MAIN_PAGE_CALENDAR_MONTHS })`, `getRecentReleases` — each falls
  back to `[]` with a logged error.
- **The release calendar on the home page covers four months, not the whole year**
  (`MAIN_PAGE_CALENDAR_MONTHS` in `MainPage.constants.ts`, sent as `months` and cut on
  `first_release` in the API). The API keeps up to 40 games per quarter and the rail renders every
  one of them, so all four quarters meant twelve months of cards — about 1.5 MB of HTML for a
  landing-page preview. The twelve months around today belong to `/calendar`, which asks for the
  per-day counts of the whole window and loads the games of one day at a time, so it is not
  limited by this rail's per-quarter cut.
- `getCatalogue` — `unstable_cache` (key `main-catalogue-v10`, `revalidate: 3600`): the catalogue
  totals the banner and the "Explore the cellar" box print, and the cards themselves —
  `platformsAPI.getAll` (also the platform total), `getTotalGamesByCount` (also the genre total),
  `getTotalGamesByThemeCount` (the theme tiles), `getAll({ take: 1 })` for the game total,
  `getTotalGamesByPlatformCount` for the count on every platform card, and one picture per genre,
  theme and platform card. A failure falls back to `EMPTY_CATALOGUE` at the call site, which drops
  the stats, the tiles and the box.
- **The tile pictures are one parallel batch, and every tile has a deadline.** Each picture is a
  rating-sorted `getAll` that takes seconds on the API, so the genres, the themes and the platforms
  were sequential loops — thirteen-plus calls, a minute of render on a cold cache. They now run in
  one `Promise.all` (genre and theme lookups still step through their vote floors inside their own
  tile), and `withDeadline` caps them at `TILE_DEADLINE_MS` so one slow query cannot hold the whole
  page: a tile that misses it keeps its count and loses its picture. The counts come from
  `getTotalGamesByPlatformCount` (cached a week in the API) rather than a `take: 1` count per
  platform, because that count is another rating-sorted scan.
- **The home page must render inside nginx's read timeout.** A cold `getCatalogue` takes about
  twelve seconds; the `mooncellar.space` `location /` therefore allows 30 s
  (`infra/nginx/mooncellar.conf`), and the page was unreachable for four hours when the timeout was
  15 s and the container restarted with an empty cache. The durable fix is the API's rating-sorted
  query, not a longer timeout.
- **A genre or theme tile pictures one of the games its hub's "Most popular" block leads with.**
  The picture comes from `getGenreTopGames(genre, count, GENRE_TILE_CANDIDATES)` or
  `getThemeTopGames(theme, count, GENRE_TILE_CANDIDATES)` in `shared/utils/genre-hub.utils.ts` —
  the same requests the hubs make (`types: ["Main Game"]`, `sortBy: "rating"`, a vote floor by
  size, lowered stepwise when it empties the block, and `themeDepth: 1` for a theme) — so sorting
  by votes or by hype would put a game on the tile that the hub does not show near the top. The
  API's `_genreRank` puts games whose first genre is the tile's genre ahead of games that merely
  carry it (Mass Effect 3 as the face of Strategy), and because the ranking never drops a game,
  the counts beside the genre tiles (from `getTotalGamesByCount`, which counts every game per
  genre) still match their hubs and the search page. A theme tile's count is
  `getTotalGamesByThemeCount`'s leading-theme count, which is the same number the theme hub prints,
  because the hub requests `themeDepth: 1`.
- **No game is pictured twice on the page.** The genre tiles, the theme tiles and the platform
  cards share one `usedGames` set of ids, and each takes the first candidate not already on the
  page — Zelda was the face of Puzzle and the face of the Switch at once, and Baldur's Gate III led
  the RPG tile and three platform cards. The set holds ids, not picture URLs: a game has several
  pictures (an artwork, a cover) and comparing URLs let the same game in twice. Same reason the
  platform cards use the cover — artworks include letterboxes, and Elden Ring's 1920×295 one was
  cropped to a black band in a 1.6:1 card.
- **The cellar shows twelve theme tiles under the genres and above the platforms**
  (`THEME_TILE_COUNT`, `themes.slice(0, THEME_TILE_COUNT)` of the leading-theme counts), two rows
  of six: a theme has far fewer games than a genre, so one row was too few to show what the
  category holds, and twelve fits two even rows with the six most played themes on the first.
- `now` — the request time in ms, passed to `ReleaseCalendar`.
- No URL state.

## Composition

1. `BGImage`.
2. `Box` banner: an uppercase eyebrow (`MAIN_PAGE_EYEBROW`), `SectionTitle as="h1" variant="display"`
   with `MAIN_PAGE_TITLE`, the description, a `dl` of the stats (games, genres, platforms — a stat
   at zero is dropped), and a stack of the first three top-rated covers (cover skipped for adult
   games when `useHideAdult()` is true). The panel carries the violet glow; its `dl` groups put the
   value first with `column-reverse`, because a `dd` must follow its `dt` in the markup.
3. `Box` "What's rising" with the game count and a `titleAction` link to `/calendar` —
   `widgets/main/ReleaseCalendar` (if any upcoming games). The rail is the home page's window on
   the calendar page (`pages/ReleaseCalendar`); its heading counts the same games, and the link is
   the only way the page is reached from the home page.
4. `Box` "Out now" — `widgets/main/ReleaseRail` with dates (if any), scrolled with the side
   arrows (`Scrollbar isHorizontal isWithArrows`), the same control as the "What's rising" rail.
5. Four title-less `Box`es in a grid — Steam, VNDB, the Gauntlet and RetroAchievements
   (`MAIN_PAGE_STEAM`, `MAIN_PAGE_VNDB`, `MAIN_PAGE_GAUNTLET`, `MAIN_PAGE_RETROACHIEVEMENTS`):
   icon, eyebrow, title, one paragraph and a link. VNDB, the Gauntlet and RetroAchievements link to
   `/games/genre/visual-novel`, `/gauntlet` and `/games?achievements=ra` (the catalogue filtered
   to games with RA sets); the Steam call to action is always there —
   `getProfileHref(userName, "settings")` for a signed-in user (where the account is connected),
   and for a guest a `<button>` that calls `openAuthModal()`, because a guest has no settings tab
   to send them to. All use the same `.feature__link` style, which resets the button's border,
   background and font so the four links line up on one baseline. A title-less `Box` renders
   without a head, which is why the four can be panels of their own.
6. `Box` "Explore the cellar" — the genre tiles (a 3-column grid, each a link
   to `/games/genre/<toSlug>` with its count), twelve theme tiles (a 6-column grid of the same
   tile at 1.5:1, two rows of six, `/games/theme/<toSlug>`) and the featured platforms as cards
   under them (a 5-column grid of the same tiles at 1.6:1, `/games/platform/<slug>`), all from
   `getCatalogue`. They share the `.genre`/`.platform` block and the `.tile__*` parts; a platform
   name is long, so `.platform__name` clamps to three lines and the platform scrim is stronger
   than the genre one, or white text on a bright cover (Super Mario Bros. 3) is unreadable.
   `.themes` drops to three columns under 1100px and two below `mediaMd`.

## ReleaseCalendar

- One horizontal timeline (`Scrollbar isHorizontal isWithArrows`) instead of a rail per quarter.
  It opens with "Tonight" (accent-ringed `MoonPhase`, the phase name as caption), then one stop per
  release day in date order, each marked with the moon of that night, the day number, the weekday
  and a countdown ("tomorrow", "in 6 days", "in 3 weeks", "in 4 months" — `Intl.RelativeTimeFormat`).
  A month label sits above the first stop of each month, with the year once it is not the
  current one.
- **The API sends up to 40 games per quarter, the 40 most anticipated by IGDB hype.** It used to
  send 12, and that cap is why a game with a known date could be missing from a quarter that has
  hundreds: Fate/Extra Record (28 January 2027) ranked 39th in Q1 2027 and never reached the
  calendar. A quarter is picked by hypes, not by date — 336 covered games release before that one
  in the same quarter, so no date-ordered cut-off would surface it either, and the full 12-month
  list is thousands. The constant is `UPCOMING_RELEASES_PER_QUARTER` in
  `apps/api/src/module/games/services/games.service.ts`; raising it is the only way to show a
  lower-ranked game, and every added game is another card in this one rail (40 per quarter is
  ~1.5 MB of HTML, ~190 KB gzipped).
- **Only a release whose label is an exact day ("Oct 13, 2026") becomes a dated stop.** The API
  puts every game of a quarter in its group, but `first_release` of a game known only as
  "Q3 2027", "Aug 2027", "2026" or "TBD" is a placeholder (often the quarter's last day). Those go
  to an undated stop at the end of their quarter — a dashed empty moon, the quarter as its title,
  "No date yet" — with each game's own label under its cover when it differs from the quarter.
  The label is `formatReleaseDate` from `entities/game/model`, the same text `ReleaseRail` shows.
- The grouping is the pure `buildReleaseCalendar` in `release-calendar.utils.ts`; dates are read
  and formatted in UTC, the zone `first_release` is stored in.
- **Everything time-dependent derives from the `now` prop, never from the clock in render.** The
  countdown, "Tonight" and the moon phases would otherwise differ between the server render and
  hydration.
- **The rail is a preview, not the calendar.** It keeps one horizontal strip and its "Tonight"
  stop; the month grid and the selected day's games live on `/calendar`
  (`pages/ReleaseCalendar`). A game that the API ranks below `UPCOMING_RELEASES_PER_QUARTER` is
  missing from here (the calendar has no per-quarter cut and shows every exact day), a `Cancelled` game never appears here (the default `$match` drops it) and
  appears on `/calendar` only in its own "Cancelled" block, and a game the catalogue only knows a
  quarter for appears here as an undated stop but not on the calendar page, which places only
  exact days.

## Rules and gotchas

- **The four feature panels need `height: 100%` on both the `Box` wrapper and its template.**
  `Box` ships `height: fit-content` on both elements, which beats the grid's stretch, so the
  panels ended at different heights and the Steam card's taller copy left the VNDB and Gauntlet
  links floating above their bottom edge. The `wrapperStyle`/`templateStyle` props are the
  supported way in; `.feature` already fills the template and puts its link on `margin-top: auto`.
- **`.features` keeps four panels on one row only above `$screenGt` (1200px).** Below it the grid
  is two columns and below `$screenMd` one, so the panels never wrap into a ragged 3 + 1 row and
  the fourth card never shrinks under the width its copy needs. Each accent is a
  `.feature_<name>` class setting `--feature-accent`; RetroAchievements is `--color-orange`, the
  only warm hue left unused by Steam, VNDB and the Gauntlet.
- **The cover sits 2px inside the tile, and that frame is the tile's own surface.** The link
  carries `overflow: clip`, `border-radius: var(--radius-x4)` and
  `background: var(--color-bg-tertiary)`; the `next/image` cover is `inset: 2px`,
  `width/height: calc(100% - 4px)`, `border-radius: calc(var(--radius-x4) - 2px)`. The scrim runs
  to the card edges (`inset: 0`, no radius of its own: the link's `overflow: clip` rounds it) — kept
  2px inside, it stopped short of the edge where the frame colour showed along the bottom corner.
  The frame colour has to be one step off the panel behind the box (`--color-bg-secondary` is the
  same tone as the box, and the inset becomes invisible), and no layer may be square under the
  mask — that is the pale wedge in `docs/rounded-tiles.md`, mechanisms A and B.
- **The hover ring is a `::before` overlay, not an outline on the link.** Same recipe as a
  selected `GameCard`: `inset: 0`, `border-radius: inherit`, `outline: 2px solid` with a negative
  `outline-offset`, accent colour on hover. An outline on the link itself is invisible — the
  absolutely positioned cover paints above it.
- **The catalogue total is not a `titleCount`.** `titleCount` takes a number and prints it
  verbatim, so `444,237` reached the heading as `(444237)`; the total belongs to the banner's
  stats, and the box title stays plain.
- **Page blocks are styled under `.container` (`.container .banner`, `.container .feature`, `.container .cellar`), not as top-level classes.**
  The classes go on `Box`'s content element through `classNameContent`, which already carries
  Box's own `display`/`flex-direction` at the same specificity; as top-level classes a flex row
  rendered as a column because Box's stylesheet loaded after the page's, and production orders
  the chunks differently from `next dev`.
- **Never catch inside the `unstable_cache` callback.** A `.catch(() => [])` inside stores the
  empty result for an hour — the platform list vanished for an hour after one render during an
  API outage. Let it throw; the `.catch` stays on the call in `Home`.
- **Change the cache key when the cached value changes shape.** `unstable_cache` returns the
  stored value under the old key for up to an hour after a deploy, so a new field read from
  `getCatalogue` would be `undefined` until the entry expires. The platform counts moved from
  `main-featured-platforms` to `main-catalogue-v1`, the whole catalogue to `main-catalogue-v2`
  when the genre tiles started using leading-genre counts, to `main-catalogue-v3` when the
  platform cards gained a picture, to `main-catalogue-v5` when the cards started skipping a
  game already pictured on the page, to `main-catalogue-v6` when the platform ordering began to
  survive a rating sort, to `main-catalogue-v7` when "made for the platform" stopped counting a
  simultaneous multiplatform release, to `main-catalogue-v8` when PC joined the Xbox family
  (each time the cards kept showing the old picks for an hour), to `main-catalogue-v9` when the
  theme tiles were added, and to `main-catalogue-v10` when the tile count went from six to
  twelve — the cached value carries the sliced tiles, not the whole catalogue, so without the bump
  the page kept rendering one row of themes for an hour.
- **Keep the page's content in the server HTML.** The calendar, rails and link lists render from
  props; do not move them behind a client-only flag or a DOM-measuring list.
- **The `<h1>` is the banner title.** `docs/seo.md` lists it as the home page's single `h1`; the
  section titles are `Box` titles (`h2`), and so are the four feature titles — the panel has no
  `Box` title above them.
- Adult covers fail closed: on the server `useHideAdult()` is true, so adult covers are not in
  the HTML.
- Counts are formatted with `toLocaleString("en-US")`, never the default locale, so the server
  and the browser print the same digits.
- Genre slugs come from `toSlug(genre)`; the genre hub resolves the slug the same way, so a
  change to one must change the other.
