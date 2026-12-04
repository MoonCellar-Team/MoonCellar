# ReleaseCalendarPage

The release calendar: every game with a release date in the twelve months around today, one month
at a time. A centred segmented switcher above the grid changes the month, the grid shows the
month's days, and the games of the selected day — today on load, even when nothing releases that
day, any day after a click — sit in a
card grid under the calendar. A signed-in visitor can switch the calendar to the games on their
wishlist. Public, and an entry point for "what comes out this month" searches.

## Routes

- `/calendar` — `src/app/calendar/page.tsx`.
- `export const dynamic = "force-dynamic"`: the moon phases, the selected day and the month on
  load all count from the request time (`now`), passed from the route with
  `new Date().getTime()`. Rendering it statically would freeze today at build time.
- Static metadata: `title: "Release calendar"` (the root layout's `%s | MoonCellar` template
  applies), `CALENDAR_PAGE_META_DESCRIPTION`, `CALENDAR_PAGE_META_KEYWORDS`, canonical
  `/calendar`; the route adds breadcrumb JSON-LD. `CALENDAR_PAGE_TITLE` is also the breadcrumb and
  breadcrumb-JSON-LD label, so the visible `h1` and the structured data cannot disagree.
- `CALENDAR_PATH`, `CALENDAR_MONTHS_BEFORE` (2) and `CALENDAR_RELEASES_MONTHS` (12) live in
  `shared/constants/common.ts`: the home page links to the path, and the route and the entity model
  both need the window. They cannot live in `entities/game/model` — a server component importing
  that barrel pulls `useGameSearch` into the server graph and the route fails to compile.

## Data

Fetched in the route and passed as props; nothing is fetched on the client.

- **The page shows twelve months and asks the API for twelve months.** `buildReleaseCalendar`
  always renders `CALENDAR_MONTHS_BEFORE` + `CALENDAR_RELEASES_MONTHS` months — from the month two
  before today to the month nine after — including months with no game, so the switcher never
  changes length and a finished month does not disappear from the calendar.
- **The route makes two requests, split on today's month.** The past slice asks
  `getUpcomingReleases({ perQuarter: 200, includeCancelled: true, fromMonth: -2, months: 2 })`
  (`GET /games/upcoming?...&fromMonth=-2&months=2`), the rest asks
  `{ fromMonth: 0, months: 12 - 2 }`. Concatenated, both `.catch` log and return `[]`.
  - The window is month-aligned: `fromMonth` moves the start to the first day of that month and
    `months` then counts from that start, so the API covers exactly the months the grid draws.
  - **The split exists because a quarter is one hype-ranked slice.** A single twelve-month request
    spends one 200-game budget on October, November and December together, and the current month
    loses releases to the two past ones; two windows give each slice its own budget. The model
    de-duplicates by game `_id` anyway, so overlapping slices cannot double a game.
- **The page asks for the API's whole quarter and for the cancelled games.** The endpoint defaults
  stay the shared baseline: 40 most anticipated games per quarter (`UPCOMING_RELEASES_PER_QUARTER`)
  with `status: { $ne: "Cancelled" }`, no month window.
  `CALENDAR_RELEASES_PER_QUARTER` (200) is the endpoint's ceiling
  (`MAX_UPCOMING_RELEASES_PER_QUARTER` and the schema's `perQuarter` maximum), so the calendar no
  longer cuts a quarter below what the API can return; a quarter is still ranked by IGDB hype and
  cut there, so a busy quarter is the most hyped 200 games of it. Games without a cover are dropped
  by the API for everyone. The home rail is the one that asks for less than the default window:
  `months: MAIN_PAGE_CALENDAR_MONTHS` (four), so the landing page previews a quarter, not a year.
- **The upcoming pipeline projects only what a calendar card reads**
  (`UPCOMING_RELEASES_PROJECTION_STAGE` in `apps/api/src/module/games/services/games.service.ts`).
  The identity and card fields — slug, name, cover, type, summary, the release date and
  `release_dates`, platforms, themes, status, the ratings, the achievement counters, VNDB, HLTB —
  plus three `igdb` fields, instead of the whole document with its characters, screenshots,
  videos, companies, genres and keywords. That keeps 200 games a quarter close in size to the old 120. A field a card reads must be added to that stage, and `release_dates` is load-bearing: the
  exact-day check reads it.
- **Cancelled games are collected, not placed on a day.** They keep a future `first_release`, so a
  cancelled title would sit on the calendar for a year (Prince of Persia: The Sands of Time
  Remake); the page shows them in their own block under the day panel instead.
- **Games the catalogue only knows a quarter for are not on this page at all.** A quarter, a month
  or a year is not a day, and a calendar cannot place it; the page is the dated calendar only, and
  the lede offers no undated list. The header's "Releases" figure is the games on the grid, so the
  count and what the page shows cannot drift apart.
- No URL state: the month switcher, the selected day and the my-games switch are component state,
  so a shared link always opens today's month with today selected.

## My games

- The route reads the request's cookies and passes the header to
  `gamesApi.getWishlistUpcomingReleases(cookieHeader, { fromMonth: -2, months: 12 })` —
  `GET /games/upcoming/wishlist?fromMonth=-2&months=12`, guarded by `AuthGuard("jwt")`, request
  `isSilent` because the failure is not something the reader asked for. The API answers **every**
  wished game whose `first_release` falls in that window, with no per-quarter cut, so a wished game
  the hype ranking keeps below the ceiling is still on the grid; a wished game without a cover is
  kept, and the grid and the card already render without one.
- **`wishlistGroups === undefined` means "no session", and the switch is not rendered at all.** A
  failed or 401 answer is treated as signed out, so a dead cookie cannot leave a control that does
  nothing; an empty array is a signed-in visitor with nothing wished, and gets the switch plus
  `CALENDAR_MY_GAMES_EMPTY_TITLE`/`_DESCRIPTION`.
- The page builds both calendars with `buildReleaseCalendar` (`useMemo`, so a switch does not
  rebuild 800 games) and picks one; the header `ToggleSwitch` (`isColorless`, `labelPosition="end"`,
  label "Show my games", sides "All"/"Mine") only switches the source. Both the stats and the
  cancelled block follow the active calendar, and switching resets the month and the selected day
  to the new calendar's defaults — the two calendars do not share month keys.
- **The public calendar stays in the server HTML.** The switch is client state, but the all-games
  grid is what a crawler and a signed-out visitor get; the wishlist is an addition, never the only
  source the page renders.

## Composition

1. `BGImage`.
2. `Box` header — `Breadcrumbs`, `SectionTitle as="h1" variant="display"`, the lede, and on the
   right a `dl` with the two figures of the active calendar (releases and cancelled) plus the
   my-games `ToggleSwitch` when the route got wishlist groups.
3. The month `Box`, full width — its title is the month and its count, and inside it the `Tabs`
   month switcher (`theme="segmented"`, `isFit isWrap`, `mobileMenuTitle="Month"`, centred above
   the grid) above `widgets/calendar/CalendarMonth`.
4. The "On this day" `Box` under the calendar — `widgets/calendar/CalendarDay`: the selected day,
   its moon, and its games in the same auto-fill grid the Games page uses
   (`repeat(auto-fill, minmax(var(--games-card-min-width), 1fr))`, two columns on a phone) of the
   shared `GameCard`, with the name under each card.
5. The cancelled `Box` under the day panel — `CalendarCancelled`: one `GameCard` with the name, a
   `Cancelled` tag and the game's release label, in the same auto-fill grid. Rendered only when
   the response carries a cancelled game.
6. `EmptyState` in a `Box` when the active calendar has no game with a date — the copy differs
   for the wishlist.

## The model

- `buildReleaseCalendar(groups, nowMs)` in
  `apps/web/src/lib/entities/game/model/release-calendar.utils.ts` — pure, UTC, exported through
  `entities/game/model` with `buildMonthCells`, `getMonthLabel` and `CALENDAR_WEEKDAYS`.
- **Every month of the window exists, even with no game.** The months are created first and the
  days are attached to them afterwards, so `months.length` is always twelve and a month a day is
  missing from is still a tab with a count of zero.
- **Today is always one of the days, even when nothing releases on it.** `buildReleaseCalendar`
  adds today's day with an empty list, so the page opens on today's month and today's date instead
  of jumping to the first day that has a release; the panel then reads the date, "0 releases" and
  the next release button.
- **A release is a day only when its label is an exact day.** It asks `formatReleaseDate` +
  `isExactReleaseDay`, the pair the home rail already uses; a quarter-only `first_release` is a
  placeholder and is dropped from the calendar.
- A release day before the window's first day is clamped to that day, and a day at or after the
  window's end is dropped: the API answers a month-aligned window, and a first release can sit on
  the first of the month before the window opens.
- Everything time-dependent derives from the `now` prop, never from `Date.now()` in render, or the
  server render and hydration disagree on today's moon.
- **Clicking a day without a release shows a panel with the date, its moon and "No releases on this
  day."** `CalendarDay` renders the fallback with the same head as a day that has games, because a
  panel with nothing but a sentence does not say which day is open.

## Rules and gotchas

- **The page is a client component because `Box` is one.** `Box`, `BGImage` and `SectionTitle`
  carry no `"use client"` and are client-only; importing them from the route would fail at
  runtime. Content is still server-rendered — the grid, every day's panel and the names are in the
  HTML, `hidden` only through the `hidden` attribute.
- **Every dated day keeps its panel in the DOM, and only the selected one is visible.** The `hidden`
  attribute, not a conditional render, is what keeps every game card and link in the server HTML
  while one panel is on screen; replacing it with `selected && <section>` would drop eleven months
  of the names from the page.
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
  after a switch; a month with no dated day selects its first day, so the panel is never empty
  because of the switch.
- `Image` sizes are literal (`17×23` in a cell, `22×30` from 1024px) because every one of them is
  a fixed-size tile; a `fill` image inside the grid would need a positioned parent per cell for no
  gain.
