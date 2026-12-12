# CharactersPage

The character catalogue at `/characters`: every character in MoonCellar with a portrait, the
games they appear in and the values the filters offer. It is the hub the character pages link
back to.

## Routes

- `/characters` — `src/app/characters/page.tsx`.
- Dynamic: the route reads `searchParams` and passes page 1 to the client as `initialData`, the
  same shape as `/lists`; there is no ISR.
- The route renders `BreadcrumbList` JSON-LD next to the page.
- Metadata: title `Characters`, canonical `/characters`, and its own `keywords`.

## Data

- `charactersApi.getCatalogue(params)` → `IGetCharactersCatalogueResponse`
  (`GET /characters/catalogue`): `{ results, total }`, with `search`, `gender`, `species`,
  `country`, `sortBy` (`name` | `updatedAt`), `sortOrder`, `page` and `take`
  (`CHARACTERS_PAGE_SIZE`, 60).
- `charactersApi.getFilters()` (`GET /characters/filters`) → the distinct `genders`, `species`
  and `countries` the filter menu offers. The API caches them in process for a day and
  refreshes them in the background once they are stale, so a reader never waits on the scan.
- The page seeds the query with `initialData` only when its `hashKey` matches the current query,
  and re-parses the URL on every `queryString` change.
- `features/characters/model/characters-query.utils.ts` owns parsing, building and pushing the
  URL; page and filters share it.

## Composition

1. `BGImage` with no game.
2. `ExpandMenu position="left"` with `CharactersFilters` (sort, name, gender, species, country).
3. `Pagination` fixed to the bottom, `CHARACTERS_PAGE_SIZE` per page.
4. `Box`: breadcrumbs, the `Characters` `SectionTitle` with the total, `AppliedFilters` chips,
   then `CharactersCards` — a `CharacterCard` link per character to `/characters/<slug>`, or
   `EmptyState` when nothing matches.

## Rules and gotchas

- **The `SectionTitle` count comes from `useAdultAwareTotal`, not from `total` directly.** The
  server seed is fetched without adult consent, so its `total` is the safe count; the hook hides
  the number while the adult decision is pending and while an allowed viewer still holds the
  seeded page, and it appears once, already correct. `Pagination` keeps the seeded `total`.
- **Every card is a link into the character page, not a drawer trigger.** The catalogue is for
  browsing and for search engines; `CharacterCard` takes `href` and renders a `Link` instead of
  its default button.
- **The grid picks a column count that divides the number of loaded cards.** `CharactersCards`
  measures itself, keeps every card the same size, and uses the largest divisor of the card
  count that still fits the width, so the rows have no empty cells. A prime count falls back
  to evenly balanced rows; a handful of cards stays at the minimum width. If the divisor would
  make a card wider than 300px, the natural `auto-fill` count is used instead. The count is
  recalculated on resize.
- **Do not slice the list on the client.** Paging is the URL's `page`, the API's `total` drives
  `Pagination`, and the grid renders exactly what the response returns.
- **The filter dropdowns render inline, `isThroughPortal={false}`.** The expand menu closes on
  an outside mousedown, and a portalled list would count as outside, so picking an option shut
  the whole menu. Keep every `Dropdown` and `SortControl` in this menu inline, as the games
  filters do.
- **Filter values are exact matches**, so a chip label and a query value are the same string;
  the "Any" option must never be sent as a filter.
- **`/characters` is in `TOP_MENU_ROUTES` and `BOTTOM_BAR_ROUTES`** because the page has a left
  `ExpandMenu`; without the entry the filters menu opens under the header and the mobile bar
  hides. The header menu links here too.
- **Character pages breadcrumb to this hub**, from `CharacterPage` and from the route's JSON-LD.
