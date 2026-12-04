# ReleaseCalendarPage

The release calendar: every game in the catalogue with a known release day, twelve months around
today, one month at a time. A centred segmented switcher above the grid changes the month, the grid
shows the month's days with their number of releases, and the games of the selected day — today on
load, any day after a click — sit in a card grid under the calendar. A signed-in visitor can switch
the calendar to the games on their wishlist. Public, and an entry point for "what comes out this
month" searches.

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

The calendar and today's games are fetched in the route and passed as props; a day the visitor
clicks is fetched on the client. Nothing else is fetched on the client.

- **The grid comes from counts, not from games.** `getUpcomingCalendar({ fromMonth: -2, months: 12 })`
  — `GET /games/upcoming/calendar?fromMonth=-2&months=12` — answers one entry per day (`date`,
  `count`, up to three `covers`) plus the cancelled games, so a year of ~6 000 releases costs
  ~60 KB instead of megabytes. The API groups the whole catalogue by release day and ranks by
  IGDB hype, so a Steam- or HLTB-imported release is on the grid the same as an IGDB one.
- **A day is loaded when it is shown.** Today's games are fetched in the route
  (`getUpcomingDayGames(today)`) so the day panel is in the server HTML for a crawler and the first
  paint; any other day is fetched through React Query (`useQuery(["upcoming-day", date], …)`,
  `staleTime` 60 s) when the visitor selects it. The response is
  `GET /games/upcoming/day?date=YYYY-MM-DD`, up to 500 games of that UTC day, hype first. The
  wishlist view needs no request: its games arrive whole.
- **The window the API answers is month-aligned.** `fromMonth` moves the start to the first day of
  that month and `months` counts from there, so the API covers exactly the months the grid draws:
  the month two before today to the month nine after.
- **No per-quarter cut and no cover filter on the grid.** The old `/games/upcoming` endpoint ranks
  each quarter by hype and keeps 200, and drops games without a cover; on a quarter with thousands
  of releases that hid most of a day's games (December 4, 2026 showed 5 of its 49). The calendar
  endpoints answer every game with an exact release day, and `CalendarMonth` draws only the covers
  it has.
- **A release is a day only when its label is an exact day.** The API checks the same rule the web
  does (`Thu, Dec 04, 2026`-shaped `release_dates[].human`, never `Dec 31,`), and the page repeats
  it for the wishlist, which is built from full game documents.
- **Cancelled games are collected, not placed on a day.** They keep a future `first_release`, so a
  cancelled title would sit on the calendar for a year; the page shows them in their own block
  under the day panel instead. The API sends the cancelled games that have a cover.
- **Games the catalogue only knows a quarter for are not on this page at all.** A quarter, a month
  or a year is not a day, and a calendar cannot place it. The header's "Releases" figure is the
  games on the grid, so the count and what the page shows cannot drift apart.
- No URL state: the month switcher, the selected day and the my-games switch are component state,
  so a shared link always opens today's month with today selected.

## My games

- The route reads the request's cookies and passes the header to
  `gamesApi.getWishlistUpcomingReleases(cookieHeader, { fromMonth: -2, months: 12 })` —
  `GET /games/upcoming/wishlist?fromMonth=-2&months=12`, guarded by `AuthGuard("jwt")`, request
  `isSilent` because the failure is not something the reader asked for. The API answers **every**
  wished game whose `first_release` falls in that window, with no per-quarter cut, so a wished game
  the hype ranking would keep below a ceiling is still on the grid; a wished game without a cover
  is kept, and the grid and the card already render without one.
- **The switch is rendered only for a visitor the app already shows as signed in.** The page reads
  `useAuthStore().isAuth` through `useIsAuthHydrated()`, the pair the header's avatar uses, so a
  request cookie on its own never leaves a control for an account the visitor is not signed in to
  (the cookie outlives a logout until it expires). `wishlistGroups === undefined` is the other half:
  a failed or 401 answer means no data to switch to. An empty array is a signed-in visitor with
  nothing wished, and gets the switch plus `CALENDAR_MY_GAMES_EMPTY_TITLE`/`_DESCRIPTION`.
- The page builds both calendars with `useMemo` and picks one; the header `ToggleSwitch`
  (`isColorless`, `labelPosition="end"`, label "Show my games", sides "All"/"Mine") only switches
  the source. Both the stats and the cancelled block follow the active calendar, and switching
  resets the month and the selected day to the new calendar's defaults — the two calendars do not
  share month keys.
- **The public calendar's grid and today's panel stay in the server HTML.** The switch is client
  state, but the all-games counts and today's games are what a crawler and a signed-out visitor
  get; the wishlist is an addition, never the only source the page renders.

## Composition

1. `BGImage`.
2. `Box` header — `Breadcrumbs`, `SectionTitle as="h1" variant="display"`, the lede, and on the
   right a `dl` with the two figures of the active calendar (releases and cancelled) plus the
   my-games `ToggleSwitch` when the route got wishlist groups.
3. The month `Box`, full width — its title is the month and its count, and inside it the `Tabs`
   month switcher (`theme="segmented"`, `isFit isWrap`, `mobileMenuTitle="Month"`, centred above
   the grid) above `widgets/calendar/CalendarMonth`.
4. The "On this day" `Box` under the calendar — `widgets/calendar/CalendarDay`: one panel for the
   selected day, its moon, its count and its games in the same auto-fill grid the Games page uses
   (`repeat(auto-fill, minmax(var(--games-card-min-width), 1fr))`, two columns on a phone) of the
   shared `GameCard`, with the name under each card. A day still loading says "Loading releases…";
   an empty day says so and offers the next release.
5. The cancelled `Box` under the day panel — `CalendarCancelled`: one `GameCard` with the name, a
   `Cancelled` tag and the game's release label, in the same auto-fill grid. Rendered only when
   the response carries a cancelled game.
6. `EmptyState` in a `Box` when the active calendar has no game with a date — the copy differs
   for the wishlist.

## The model

- `entities/game/model/release-calendar.utils.ts` — pure, UTC, exported through
  `entities/game/model` with `buildMonthCells`, `getMonthLabel`, `withDayGames`, `CALENDAR_WEEKDAYS`
  and the `I*` types.
- `buildCountsCalendar(days, cancelled, nowMs)` builds the twelve months and the day cells from the
  API's per-day counts; `buildReleaseCalendar(groups, nowMs)` builds the same shape from full game
  groups (the wishlist), de-duplicated by game `_id`; both share one assembler.
- **Every month of the window exists, even with no game.** The months are created first and the
  days are attached to them afterwards, so `months.length` is always twelve and a month a day is
  missing from is still a tab with a count of zero.
- **Today is always one of the days, even when nothing releases on it.** The assembler adds today
  with an empty list, so the page opens on today's month and today's date instead of jumping to
  the first day that has a release; the panel then reads the date, "0 releases" and the next
  release button.
- `withDayGames(calendar, dateTime, games)` fills a day once its games arrive (and `today.games`
  when it is today), so the loaded state is part of the calendar the widgets render.
- A release day before the window's first day is clamped to that day, and a day at or after the
  window's end is dropped: a first release can sit on the first of the month before the window
  opens.
- Everything time-dependent derives from the `now` prop, never from `Date.now()` in render, or the
  server render and hydration disagree on today's moon.

## Rules and gotchas

- **The page is a client component because `Box` is one.** `Box`, `BGImage` and `SectionTitle`
  carry no `"use client"` and are client-only; importing them from the route would fail at
  runtime. Content is still server-rendered — the grid, today's panel and its names are in the
  HTML.
- **Only today's panel is in the server HTML; the panels of other days are not.** They are fetched
  when clicked, so a crawler sees today's releases and the counts of every other day. The earlier
  "every dated day keeps its panel in the DOM" rule depended on every game being sent; the calendar
  is too big for that, so it was replaced rather than kept.
- **The grid cells are buttons, not links.** A cell selects a day (`aria-pressed`), it does not
  navigate; its covers are decorative and its `aria-label` reads "Thu, 3: 5 releases", built from
  the day's count, because a day without releases has no `ICalendarDay` to take one from.
- **A cell's covers and count come from `ICalendarDay.count`/`covers`, never from `games`.** Those
  fields exist precisely because the games of most days are not loaded.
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
- **A day with a count but no loaded games must not read "No releases".** `CalendarDay` shows
  "Loading releases…" while the request is in flight and only falls back to "No releases on this
  day." when the day really has none — the earlier panel counted `games`, so a day whose game list
  had not arrived looked empty.
- `Image` sizes are literal (`17×23` in a cell, `22×30` from 1024px) because every one of them is
  a fixed-size tile; a `fill` image inside the grid would need a positioned parent per cell for no
  gain.
