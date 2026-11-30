# ListsPage

The catalogue of public custom lists made by players, filterable by name, author, contained
games, size and last update, 24 per page. Public.

## Routes

- `/lists` — `src/app/lists/page.tsx`.
- Dynamic: the route reads `searchParams`, parses them with `parseListsQuery`
  (`features/lists/model/lists-query.utils`), fetches `listsAPI.getLists(params)` and passes
  `initialParams` + `initialData`. A failed fetch passes `undefined`.
- Static metadata: title `Lists`, canonical `/lists`, own keywords. The route renders
  `BreadcrumbList` JSON-LD and wraps the page in `Suspense` with `ListsPageSkeleton`, handing it
  `isFiltered={hasListsFilters(params)}`.

## Data

- `useListsQuery(params, { initialData: seededData })` — seeded only when
  `hashKey(listQueryKeys.catalogue(params))` matches the key of `initialParams`.
- `useGamesByIdsQuery(getListsGameIds(params))` — resolves game ids in the "contains" filter to
  names for the chips.
- URL state: `search`, `author`, `games`, `gamesMode`, `minGames`, `updated`, `sortBy`,
  `sortOrder`, `page`. Every write goes through `pushListsQuery`, which uses
  `window.history.pushState`.

## Composition

1. `BGImage`.
2. Left `ExpandMenu` "Filters" → `features/lists/ui/ListsFilters`.
3. `Pagination` (fixed, `take={CUSTOM_LISTS_PAGE_SIZE}`).
4. `Box`: `Breadcrumbs`, `SectionTitle as="h1"` "Lists" with the total as its `count` and a
   "Collections" `Button` as its `action` (the way to `/collections`, which no other page
   links to), `AppliedFilters` chips derived here from the parsed query, then `EmptyState` or
   `ListCardsGrid` of `ListCard`s. While loading, `ListCardsGrid isLoading` holds
   `CUSTOM_LISTS_PAGE_SIZE` `ListCardSkeleton`s.

## Loading state

- `ListsPageSkeleton` (`ListsPageSkeleton.tsx`, its own `"use client"` module sharing
  `ListsPage.module.scss`) is the route's `Suspense` fallback. It draws the page's own blocks —
  `BGImage`, the `Box` at `--page-height-available`, the crumbs line, the `h1` bar with the
  "Collections" action, the chip row and `ListCardsGrid isLoading` with
  `CUSTOM_LISTS_PAGE_SIZE` (24) `ListCardSkeleton`s in the same grid — so the cards land where
  the placeholders were.
- The chip row is drawn only with `isFiltered`, computed by the route with `hasListsFilters`
  from the query it already parsed: `AppliedFilters` renders nothing without filters.
- `ListCardsGrid` announces the loading itself (`role="status"` on its grid), so the skeleton
  wrapper carries no second one.

## Catalogue order

- The API groups the catalogue into three tiers before anything else: player lists with more
  than ten likes, then the MoonCellar collections (`isGenerated`), then every other list. A
  chosen sort orders the cards inside a tier, and `asc`/`desc` never swap the tiers. The page
  does no ordering of its own — `pushListsQuery` writes `sortBy`/`sortOrder` and the server
  sorts, because it only loads 24 cards of the total.
- Every sort ends on `_id`, so paging with `Pagination` never repeats or skips a card.
- A private list is not in the catalogue at all: the API's match is `isPrivate: false`, so neither
  the chip filters nor the search modal (`useListsQuery`) can surface one.

## Rules and gotchas

- **The URL is the only filter state.** Chips are derived from `parseListsQuery` on every render
  and removed with `pushListsQuery`; keeping a copy in component state makes chips and results
  drift apart.
- **Write with `pushListsQuery` (`pushState`), never `router.push`** — the server re-render
  delays `useSearchParams` and the client query sees the new key too late.
- **Seed `initialData` only for the server's key**, or a new filter shows the old results until
  `staleTime` runs out.
- **"Clear all" keeps `sortBy`/`sortOrder`.** Sorting is not a filter.
- Gate the skeleton on `isLoading` (wrapped in `useMinimumLoading`), never on `isFetching`.
