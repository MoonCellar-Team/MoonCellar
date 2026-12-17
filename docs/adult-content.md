# Adult content

Adult content is a game whose `themes` contain `Erotic` (the exact IGDB spelling), and every
character that appears in such a game. The web app decides whether a request may see it; the API
enforces that decision on everything it returns.

## Who decides

`useHideAdult()` in `apps/web/src/lib/shared/hooks/useHideAdult.ts` is the single answer, and it
fails closed: content is hidden unless the geo lookup says the country is allowed, the viewer's
`showAdultContent` setting is on, and the auth store has hydrated. Outside `next dev` an unknown
country — no client IP, a missing `GeoLite2-Country.mmdb`, a failed `/api/geo` — counts as blocked
(`GEO_BLOCK_COUNTRIES`, `RU` by default).

## How the decision travels

`AdultConsentSync` (mounted once in `src/app/layout.tsx`) mirrors `useHideAdult()` into
`shared/api/adult-consent.api.ts`, and the request interceptor in `shared/api/agent.api.ts` sends
`x-adult-consent: 1` on every request while content is allowed. The API reads it from an
`AsyncLocalStorage` context set by a middleware in `apps/api/src/main.ts`.

A request without the header is filtered. That is deliberate: server-side renders, the sitemap,
crawlers and internal callers never carry a viewer's consent, so they must see the safe catalogue.

## What the API filters

- **Games**: `adultGamesMatch()` in `apps/api/src/shared/games.ts` becomes
  `{ themes: { $nin: ["Erotic"] } }` and is spread into the list aggregates, the search, the
  rating-sorted queries and the count endpoints.
- **Characters**: a character is adult when one of its `gameIds` points at an adult game
  (`gameIds` also holds the games it only appears in as a spoiler, so it covers those), and the
  catalogue filters on the stored `isListed` and `isAdult` fields
  (`apps/api/src/shared/character-derived.ts`, filled by `CharacterDerivedService`) rather than
  on its game ids: `{ isListed: true, isAdult: false }` for a viewer without consent. Until the
  background fill has finished, the catalogue keeps the older `adultCharactersFilter()` in
  `characters.service.ts`, which excludes those characters by an id set cached for five minutes;
  that filter still serves the game page's character tab.
- **Counts**: `/games/count-by-genre|-platform|-theme` no longer use `CacheInterceptor` — its key
  is the URL, so it served one consent group's numbers to the other. They use the service's
  `countsCache`, keyed by consent and refreshed weekly. Their responses also carry
  `Cache-Control: private, max-age=600` and `Vary: x-adult-consent`, so the browser may replay a
  cached variant only for the same consent state.
- **Character detail** always returns `isAdult`, whatever the consent, so the page can decide.

## What the pages do

A hidden adult game or character renders `ContentUnavailable` — "This content is unavailable." —
and ships `robots: noindex, follow`, because the URL stays reachable for a viewer whose settings
allow it and must not be indexed either way. `AdultGate` does the same for a character page. Admins
get no exception: the gate reads the account setting and the region only.

The decision has three states (`useAdultContentState`): `pending` until the auth store hydrates and
`/api/geo` answers, then `hidden` or `allowed`. A pending page shows a loader, never the
"Restricted" block — `useHideAdult()` fails closed, so rendering it directly put the block on a
consenting viewer's screen until the store hydrated.

**The catalogue total is withheld until the decision is known.** `/games` and `/characters` are
seeded from a server fetch without the header, so the `total` in their HTML is the safe count.
`useAdultAwareTotal` (`apps/web/src/lib/shared/hooks/useAdultAwareTotal.ts`) returns `undefined`
while the decision is `pending`, and while it is `allowed` but the query still holds the
server-seeded page; the `SectionTitle` count then appears once, already correct. Without that, a
consenting viewer watched the count jump the moment `AdultConsentSync` invalidated the seed and the
query refetched with the header. `Pagination` keeps the seeded total, which only changes the page
links, not a number on screen.

**The hub counts follow the same rule, from the same source as the header menu.** A genre, theme
or platform hub is ISR and renders without the header, so its own `total` is the safe count, while
the header menu beside it asks `/games/count-by-*` with the header. `useHubCount`
(`apps/web/src/lib/pages/HubPage/useHubCount.ts`) reads the menu's `useHubCountsQuery` cache entry
instead, so the two numbers cannot disagree, and it withholds the number while the decision is
`pending`.

The header warms that query — and the platform names beside it — once, silently, as soon as it
mounts (`HeaderPrefetch`). The consent header is the same one every client request carries, so the
warm cache holds the same numbers the menu would have fetched; a viewer whose decision changes gets
it refetched by `AdultConsentSync`'s invalidation, so a prefetch made before the consent is known
never reaches them as the final state.

## Known limits

- Server-rendered lists and the sitemap never contain adult games, even for a consenting viewer;
  their client-side queries do. The counts of those lists follow the same rule: the HTML carries
  the safe total, and the page hides it until the client's own answer arrives.
- A consent flip reaches the API's count cache key immediately, but the character id cache keeps
  its five-minute window, and React Query invalidates on the change.
