# HubPage

A landing page for one genre, one theme or one platform: intro and counts, the most popular
games, recent releases, the first page of all games, and links to sibling hubs. Public, built for
search traffic. One presentational component serves all three hub routes; all text and data come
in as props.

## Routes

- `/games/genre/[slug]` — `src/app/games/genre/[slug]/page.tsx`.
- `/games/theme/[slug]` — `src/app/games/theme/[slug]/page.tsx`.
- `/games/platform/[slug]` — `src/app/games/platform/[slug]/page.tsx`.
- All ISR: `revalidate = 3600` with `generateStaticParams() { return []; }`. None reads
  `searchParams`, which is what keeps them cacheable — hubs have no pagination.
- The slug is resolved against a `React.cache`d list (`gamesApi.getTotalGamesByCount` for
  genres, matched with `toSlug`; `gamesApi.getTotalGamesByThemeCount` for themes, matched with
  `toSlug`; `platformsAPI.getAll` for platforms, matched on `slug`).
  The lookup throws when the API fails, so a failed render is never cached and the page shows
  the error boundary instead of a 404. `generateMetadata` returns "Page not found" + `noindex`
  only when the lookup succeeded and the slug is unknown, and a neutral `{ title: "Games" }`
  when it failed; only the page component calls `notFound()`.
- Metadata: `<Name> Games`, canonical, description with the game count, full `openGraph` with
  the default image; `robots: { index: false, follow: true }` below 100 games.
- Routes render `BreadcrumbList` and (when non-empty) `ItemList` JSON-LD.

## Data

All fetched in the route with `gamesApi.getAll`, each block falling back to an empty result:

- Most popular: `types: ["Main Game"]`, `sortBy: "rating"` (the API's Bayesian average, so a game
  needs votes before its average counts — see `apps/api/CLAUDE.md`), `votes` (genre and theme: 100
  at ≥5 000 games, else 20; platform: always 20), `take: 5`. A genre builds the request with
  `getGenreTopGames` and a theme with `getThemeTopGames`, both from
  `shared/utils/genre-hub.utils.ts`; the latter adds `themeDepth: 1`, its vote floor and retries
  the same query with a lower one (20, then 0) when the floor empties the block — Visual Novels
  have no leading-genre game with 100 combined votes, and the block used to render empty. The home
  page's genre and theme tiles call the same helpers, so a tile always pictures the game this
  block leads with.
- Recent releases: `types: ["Main Game"]`, `sortBy: "first_release"`,
  `years: [null, currentYear]`, `take: takeHubRecentGames` (6).
- All games: `take: takeHubGames` (30), page 1.
- **A genre filter orders rather than narrows.** The API ranks games by where the genre sits in
  their `genres` list (`_genreRank`) before the requested sort, so the hub's own games lead and a
  game merely tagged with the genre stays in the list further down. Filtering by the first slot
  instead was tried and reverted: Portal 2 left Puzzle and Hollow Knight left Indie, and the
  intro's number disagreed with the search page. The count comes from `getTotalGamesByCount`,
  which counts every game per genre, so the hub announces the same 54,611 Strategy games that
  `/games?selectedGenres[]=Strategy` finds. The recent block sorts by `first_release`, which the
  API does not rank, so its dates stay in order. Platform hubs are unaffected: a game has one
  platform list with no order to it.
- **A theme hub narrows to the leading theme instead of ranking by position.** A theme is a tag
  IGDB attaches to dozens of games at once, so every request of the theme route carries
  `themeDepth: 1` (matching `themes.0`) and the counts come from `getTotalGamesByThemeCount`,
  which groups on the first theme. Games that merely carry the theme are still findable through
  the catalogue, where "Show all" keeps `themeDepth=1` so the hub's number and the filtered page
  agree.
- Link section: genres with ≥100 games, every theme, or the first 24 platforms.

No client queries and no URL state; "Show all" links to `/games?selectedGenres[]=…`,
`/games?selectedThemes[]=…&themeDepth=1` or `/games?selectedPlatforms[]=<platformId>`.

## Composition

1. `BGImage` of the top game.
2. `Box`: `Breadcrumbs`, `SectionTitle as="h1" variant="display"` title, stats, intro. The
   stats stay an inline text row (`<b>value</b> label`), not `StatTile`s — a row of bordered
   tiles would outweigh the headline it sits under.
3. `Box` "Most popular" (only with a top game): featured `GameCard` with rank 01 and name link,
   then ranked `GameCard`s, then the note.
4. `Box` with the middle title/hint and `GamesCards` of recent releases.
5. `Box` with all games (`GamesCards`) and the "Show all N games" link — a full-width
   `Button href` (default colour).
6. `Box` of sibling hub chips, active one highlighted.

## Rules and gotchas

- **Never read `searchParams` in a hub route.** It disables the cache; filtering belongs to
  `/games`.
- **Keep `generateStaticParams` returning `[]`.** Without it `revalidate` does nothing on a
  dynamic segment, and returning real params would make the build depend on the API.
- **Pass the page size as `limit` to `GamesCards`.** The column count is snapped to a divisor of
  `limit`, so 30 games never leave a ragged last row.
- **Restate `siteName`, `type`, `locale` and `images` in `openGraph`.** The page-level object
  replaces the root one.
- **Never turn a failed slug lookup into an empty list.** `getGenres`/`getThemes`/`getPlatforms`
  used to `.catch(() => [])`, so an API outage made every hub call `notFound()` and ISR cached
  that 404 for an hour. Let the lookup throw (an errored render is not cached) and catch only in
  `generateMetadata`, where the fallback must not carry `noindex`. The same applies to the
  platform and theme hubs' metadata counts: a failed count is not "0 games".
- **Do not catch inside an `unstable_cache` callback** if the lookup ever moves into one — a
  cached `[]` would turn every hub into a 404 for the whole revalidate window.
