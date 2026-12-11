# CharacterPage

One character at `/characters/<slug>`: the portrait, the names and akas, the non-spoiler facts,
the description, the favourite button and the games the character appears in. The page exists so
a character has a link to send to someone, instead of only the drawer on a game page.

## Routes

- `/characters/[slug]` — `src/app/characters/[slug]/page.tsx`.
- ISR: `revalidate = 3600` with `generateStaticParams() { return []; }`, so nothing is prerendered
  at build time and each page is cached on first visit.
- `params.slug` goes through `decodeSlug` before the lookup, as on the game page.
- `getCharacter` is `React.cache`d and shared by `generateMetadata` and the page. A missing
  character answers "Page not found" + `noindex` from metadata and `notFound()` from the page; a
  failed lookup returns neutral metadata (`Character`) and the page's throw renders
  `src/app/error.tsx`, never a 404 body.
- Metadata: title = character name, description = the description as plain text (capped at 300
  characters) or a fallback, keywords from the name and akas, canonical `/characters/<slug>`.
  A full `openGraph` block carries the mug shot through `/img/image-proxy` (400×533), and the
  `twitter` block restates card, title, description and image, because the root layout's twitter
  object has only `card`.
- The route renders `BreadcrumbList`, a `Person` for the character and an `ItemList` of the
  visible games only, never the spoiler ones.

## Data

- `charactersAPI.getBySlug(slug)` → `ICharacterResponse` (`GET /characters/:slug`). A missing slug
  answers 404, which `fetchOrNull` turns into `null`.
- The route loads every game the character appears in with one `gamesApi.getByIds` request: the
  union of `gameIds` and `spoilerGameIds`, rebuilt in that order so the page does not depend on the
  catalogue's order. A failed game request leaves the page without games instead of failing it.

## Composition

1. `BGImage game={visibleGames[0]}` — the first visible game as the backdrop; never a spoiler one.
2. `Box`: breadcrumbs (Home → Characters → name), then `CharacterProfile` with `variant="page"` and
   `as="h1"`, whose `action` is `FavoriteCharacterButton`.
3. `Box`: the `Appears in` `SectionTitle` with the visible game count and, when some games are
   spoilers, a `SpoilerButton` in the action slot; then `GamesCards` (`isWithoutScroll`) or an
   `EmptyState`.

## Rules and gotchas

- **Spoiler games are hidden by default.** `character.spoilerGameIds` marks games whose appearance
  spoils the story; their cards render only after the "Show spoiler games" button, and the note
  above the grid says how many are hidden. Do not drop the note: a reader has to know something is
  hidden.
- **`CharacterProfile` gets no `games` node on this page.** The games block is a separate `Box`, so
  the profile does not repeat the drawer's "Appears in:" heading above the section title.
- **`CharacterProfile` is shared with the drawer.** The page uses `variant="page"` (two-column
  portrait layout) and `as="h1"`; the drawer keeps the default `variant="drawer"` and `h2`.
- **Do not read `searchParams`.** The page must stay ISR.
- **The drawer links here.** `CharacterDetails` renders an "Open page" `Button` to
  `getCharacterHref(character.slug)` next to the favourite button; the drawer closes on the route
  change.
- Adult filtering fails closed: `CharacterPortrait` hides an explicit mug shot on the server and
  until the viewer's settings resolve.
