# ReleaseCalendarPage

The release calendar: every upcoming game the catalogue can put on a day, one month at a time.
A centred segmented switcher above the grid changes the month, the grid shows the month's days,
and the games of the selected day — today on load, any day after a click — sit in a card grid
under the calendar. Public, and an entry point for "what comes out this month" searches.

## Routes

- `/calendar` — `src/app/calendar/page.tsx`.
- `export const dynamic = "force-dynamic"`: the moon phases, the selected day and the month on
  load all count from the request time (`now`), passed from the route with
  `new Date().getTime()`. Rendering it statically would freeze today at build time.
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
- **Games the catalogue only knows a quarter for are not on this page at all.** A quarter, a month
  or a year is not a day, and a calendar cannot place it; the page is the dated calendar only, and
  the lede offers no undated list. The two header figures still count them ("Upcoming" is every
  game the API returned, "With a date" is the ones on the grid).
- No URL state: the month switcher and the selected day are component state, so a shared link
  always opens today's month with today selected.

## Composition

1. `BGImage`.
2. `Box` header — `Breadcrumbs`, `SectionTitle as="h1" variant="display"`, the lede, and a `dl` of
   the two figures (upcoming, with a date).
3. The month `Box`, full width — its title is the month and its count, and inside it the `Tabs`
   month switcher (`theme="segmented"`, `isFit isWrap`, `mobileMenuTitle="Month"`, centred above
   the grid) above `widgets/calendar/CalendarMonth`.
4. The "On this day" `Box` under the calendar — `widgets/calendar/CalendarDay`: the selected day,
   its moon, and its games in the same auto-fill grid the Games page uses
   (`repeat(auto-fill, minmax(var(--games-card-min-width), 1fr))`, two columns on a phone) of the
   shared `GameCard`, with the name under each card.
5. `EmptyState` in a `Box` when the API returns no game with a date.

## The model

- `buildReleaseCalendar(groups, nowMs)` in
  `apps/web/src/lib/entities/game/model/release-calendar.utils.ts` — pure, UTC, exported through
  `entities/game/model` with `buildMonthCells`, `getMonthLabel` and `CALENDAR_WEEKDAYS`.
- **A release is a day only when its label is an exact day.** It asks `formatReleaseDate` +
  `isExactReleaseDay`, the pair the home rail already uses; a quarter-only `first_release` is a
  placeholder and is dropped from the calendar.
- A date in the past of the current quarter is clamped to today: the API only sends future
  first releases, but a game released at midnight today is behind `now` and is still "out today".
- Everything time-dependent derives from the `now` prop, never from `Date.now()` in render, or the
  server render and hydration disagree on today's moon.

## Rules and gotchas

- **The page is a client component because `Box` is one.** `Box`, `BGImage` and `SectionTitle`
  carry no `"use client"` and are client-only; importing them from the route would fail at
  runtime. Content is still server-rendered — the grid, every day's panel and the names are in the
  HTML, `hidden` only through the `hidden` attribute.
- **Every dated day keeps its panel in the DOM, and only the selected one is visible.** The `hidden`
  attribute, not a conditional render, is what keeps every game card and link in the server HTML
  while one panel is on screen; replacing it with `selected && <section>` would drop three
  quarters of the names from the page.
- **The grid cells are buttons, not links.** A cell selects a day (`aria-pressed`), it does not
  navigate; its covers are decorative and its `aria-label` reads "Thu, 3: 5 releases", built from
  the cell's own weekday, because a day without releases has no `ICalendarDay` to take one from.
- **Today is dashed, the selected day is ringed.** Both classes can land on the same cell; the
  selected rule wins, and the dashed border is the only "today" marker, so the two states never
  look alike.
- **The day's games are the shared `GameCard`, with the name printed under the card.** `GameCard`
  carries no name of its own — its overlays are the crown and the ratings — and a day panel
  without names cannot be read, so the caption is the one thing a `GameCard` does not ship. The
  columns follow the Games page (`--games-card-min-width`, two columns on a phone) because the
  games block is page-wide, not a sidebar.
- **The month switcher is the shared `Tabs`, never a row of buttons.** It is an uncontrolled
  switcher: `onTabClick` writes the page's `monthIndex`, and `defaultTabIndex` + `isUseDefaultIndex`
  feed the selection back into the row. Switching a month selects that month's first dated day
  unless the selected day is already in it, so the day panel never shows a day from another month
  after a switch.
- `Image` sizes are literal (`17×23` in a cell, `22×30` from 1024px) because every one of them is
  a fixed-size tile; a `fill` image inside the grid would need a positioned parent per cell for no
  gain.
