# ReleaseCalendarPage

The release calendar: every upcoming game the catalogue can put on a day, one panel per month
with a real month grid and the day's releases listed under it, an undated band for the games the
catalogue only knows a quarter for, and a "Tonight" panel with the next week beside the first
month. Public, and an entry point for "what comes out this month" searches.

## Routes

- `/calendar` — `src/app/calendar/page.tsx`.
- `export const dynamic = "force-dynamic"`: the moon phases, "Tonight" and the month chips count
  from the request time (`now`), passed to the page from the route with `new Date().getTime()`.
  Rendering it statically would freeze tonight at build time.
- Static metadata: `title: "Release calendar"` (the root layout's `%s | MoonCellar` template
  applies), `CALENDAR_PAGE_META_DESCRIPTION`, `CALENDAR_PAGE_META_KEYWORDS`, canonical
  `/calendar`; the route adds breadcrumb JSON-LD. `CALENDAR_PAGE_TITLE` is also the breadcrumb and
  breadcrumb-JSON-LD label, so the visible `h1` and the structured data cannot disagree.
- `CALENDAR_PATH` lives in `shared/constants/common.ts` because the home page links here; a path
  owned by the page cannot be imported by another page without reversing the layers.

## Data

Fetched in the route and passed as props; nothing is fetched on the client.

- `gamesApi.getUpcomingReleases()` — `GET /games/upcoming`, all four quarters in one response,
  `.catch` logs and returns `[]`.
- The API sends the **40 most anticipated games per quarter** (`UPCOMING_RELEASES_PER_QUARTER`),
  not every release of that quarter, and drops games without a cover. It also drops `Cancelled`
  games: a cancelled title keeps a future `first_release` and would otherwise sit on the calendar
  for a year (Prince of Persia: The Sands of Time Remake). A global filter on the API is
  `status: { $ne: "Cancelled" }` in `getUpcomingReleases`, which the home "What's rising" rail
  shares.
- No URL state: the month chips are in-page anchors, so a shared link always opens the whole
  page.

## Composition

1. `BGImage`.
2. `Box` header — `Breadcrumbs`, `SectionTitle as="h1" variant="display"`, the lede, a `dl` of the
   three figures (upcoming, with a date, no date yet) and the month chips.
3. The first month and "Tonight" in one row: a `2fr/1fr` grid that collapses to one column below
   1024px. The month panel is `widgets/calendar/CalendarMonth`, the aside is
   `CalendarTonight` (the phase of tonight's moon, the games released that night, then the dated
   releases of the next seven days as links into their day rows).
4. One `Box` per remaining month, full width, each `CalendarMonth`.
5. `Box` "No date yet" — `CalendarUndated`, each game with its own label ("Q4 2026", "Aug 2027")
   and a link to the game.

## The model

- `buildReleaseCalendar(groups, nowMs)` in
  `apps/web/src/lib/entities/game/model/release-calendar.utils.ts` — pure, UTC, exported through
  `entities/game/model` with `buildMonthCells`, `getMonthLabel` and `CALENDAR_WEEKDAYS`.
- **A release is a day only when its label is an exact day.** It asks `formatReleaseDate` +
  `isExactReleaseDay`, the pair the home rail already uses; a quarter-only `first_release` is a
  placeholder, so those games go to the undated band instead of a day.
- A date in the past of the current quarter is clamped to today: the API only sends future
  first releases, but a game released at midnight today is behind `now` and is still "out today".
  It shows in both the month grid and "Tonight" on purpose — the grid is the month, the aside is
  the evening.
- Everything time-dependent derives from the `now` prop, never from `Date.now()` in render, or the
  server render and hydration disagree on tonight's moon and the week.

## Rules and gotchas

- **The page is a client component because `Box` is one.** `Box`, `BGImage` and `SectionTitle`
  carry no `"use client"` and are client-only; importing them from the route would fail at
  runtime. Content is still server-rendered — the grid, the names and the links are in the HTML —
  because nothing here is gated on client state.
- **The names live in the day list under each grid, not in the cells.** A 7-column grid has room
  for three 17px covers and a count per day; the cell links to the day's row (`#day-YYYY-MM-DD`)
  where every game, its genre and its cover are readable and in the HTML.
- **The cell cover is decorative, the day link carries the meaning.** The grid anchor is labelled
  "Wed, 3: 4 releases" so the calendar is usable with a screen reader, and its covers are `alt=""`.
- **Month panels carry the anchor id (`#month-YYYY-MM`) and the day rows carry
  `#day-YYYY-MM-DD`;** `.container > *` restates `scroll-margin-top` so the sticky header does not
  cover the target after a chip or cell jump.
- `Image` sizes are literal (`17×23` in a cell, `34×44` in the day list, `68×92` in "Tonight")
  because every one of them is a fixed-size tile; a `fill` image inside the grid would need a
  positioned parent per cell for no gain.
