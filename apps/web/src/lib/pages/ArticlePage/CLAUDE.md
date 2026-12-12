# ArticlePage

One published post. A game article shows the game it is about in a panel beside the text; site
news shows the games the post is filed under and the latest posts there instead. Public.

## Routes

- `/news/[slug]` — `src/app/news/[slug]/page.tsx`.
- ISR: `revalidate = 3600`, `generateStaticParams()` returns `[]`. The admin editor purges a post
  with `revalidateArticlePage` (`entities/article/api/article.actions.ts`) after every save and
  delete.
- The route loads the post with `fetchOrNull(articlesAPI.getBySlug)` inside `React.cache`; a
  missing or unpublished post is `notFound()` from the page component, and `generateMetadata`
  returns neutral metadata when the request fails.
- Metadata: title, description from the summary, canonical `/news/<slug>`, a full Open Graph
  block (`type: article`, `publishedTime`, `modifiedTime`, the post image or the game cover,
  `og-default.png` otherwise). JSON-LD: `Article` and `BreadcrumbList`.

## Data

- A game article: the full game through `gamesApi.getByIds({ _ids: [id] })` and its player
  counts through `gamesApi.getStats`, both server-side.
- Site news: the four latest posts (`articlesAPI.getArticles({ take: 4 })`), minus this one.
- A post's `games` arrive on the same `GET /articles/by-slug` response, in the order the editor
  saved them (`gameIds`), already narrowed to the fields the panel needs. The main `game` of a game
  article is never part of that list.
- Comments load on the client from `GET /articles/:articleId/comments` through
  `widgets/news/ArticleComments`; nothing of them is in the server render.
- On the client, every open registers a view: `useRegisterArticleViewMutation` posts
  `POST /articles/:id/views` once per mount, silently (`isSilent`, a failure toasts nothing). The
  API counts one view per visitor per 30 minutes, so reloads in a row do not inflate it.
- An admin's count comes from `useAdminArticleQuery(article._id)` — the only response that carries
  `views` — enabled once the view request has settled, so the number includes this open.

## Composition

1. `BGImage` with the game, or the default one for site news.
2. A grid that fills the page container, like every other page: the head `Box`, the body `Box`,
   the comments and the "More from News" teasers in one full-width row, with an `aside` beside the
   first three in one column of `--article-sidebar-width` (400px) — areas
   `head side / body side / comments side / more more`; below 1180px it stacks
   `head / side / body / comments / more` for a game article and
   `head / body / comments / side / more` for site news. A post with an empty side (no game, no
   filed games) drops the column entirely (`page_withoutSide`), so the text is not squeezed beside
   a blank gutter.
3. Head `Box`: `Breadcrumbs`, a meta row (`Badge` with the kind, date, reading time; for admins
   the view count and "Edit post", pushed to the right), the `h1`, the summary, the author with
   `Avatar`.
4. Side, in one `styles.side` column with `--gap-x4` between the blocks:
   `widgets/news/ArticleGamePanel` for a game article — a `GameWinner` in compact mode, the same
   card the Gauntlet shows for a winner, so one game fills the column the way a poster wall does —
   and `widgets/news/ArticleGamesPanel` for the games a post is filed under. The column is
   `--article-sidebar-width` (400px) wide, two `GameCard`s per row — the same card as Games — and
   the list scrolls inside the sticky column once it is taller than the viewport.
5. Body `Box`: the post image (or the game's first artwork) and `RichText size="article"`.
6. `widgets/news/ArticleTeasers`: a full-width "More from News" `Box` under the comments, three
   cards with a 16:9 banner, the kind, the title, the summary and the date. It replaced the side
   "Latest posts" list, so nothing below the text depends on the side column.
7. `widgets/news/ArticleComments`: a "Comments" `Box` (`id="comments"`) with
   `features/comments/ui/CommentThread` for the post — the same editor, votes, reports and
   moderation as game comments. Guests read the comments and get "Sign in to join the
   discussion" instead of the form.

## Rules and gotchas

- **Load the game with `getByIds`, not `getById`.** `GET /games/by-id/:id` reads `_id` from the
  query string while `gamesApi.getById` sends it in the path, so it answers 400 and the panel
  disappears.
- **An adult game hides its media for viewers who hide adult content**: the cover in the panel,
  the background and the post image (`getArticleImage`, `isArticleMediaHidden`). The text stays.
- **"Edit post" waits for `useIsAuthHydrated`**, like every admin control read from the persisted
  auth store.
- **The view count is never part of the route's data.** The page is ISR, so anything the server
  render reads is cached in the HTML every visitor gets; `GET /articles/by-slug` does not return
  `views`, and the count is loaded on the client for admins only.
- Panel padding is `--article-box-padding`, which drops to `--padding-x3` below 768px; pass it
  through `contentStyle`, never a class on `Box`'s content.
- **The comments are deferred (`CommentThread isDeferred`).** They are fetched and the `/comments`
  socket is followed only once the panel comes within 400px of the screen, so a reader who never
  scrolls down opens no connection. The route is ISR, so they could not be server-rendered
  anyway.
- **`#comments` (the link of every notification about a post comment) is scrolled to by
  `ArticleComments` itself**, in an effect, as `GameCommunity` does for `#discussion`: the page
  scrolls `#page-scroll`, not the document, and the browser's own fragment jump left the post at
  the top. `scroll-margin-top: var(--container-padding-top)` on the panel keeps its heading clear
  of the header.
- **The post fills the page container like every other page; nothing is capped to a reading
  measure.** The grid takes `.container`'s width (`--page-width`), the panels stretch with it and
  the sidebar sits beside them, so a post lines up with Games, Lists and the news feed. Capping the
  grid at the old `--article-page-width` (1080px) made a post the only page narrower than the
  site, and moving the cap to the text column left the same 300px of air between the text and the
  sidebar — the panels have to reach the sidebar. A page that needs a shorter line caps its own
  text with `--text-measure`.
- **`ArticleGamesPanel` is a poster wall, not a list of titled rows.** Each card is only the
  cover, linked to the game and labelled with `aria-label`; the panel header carries the count
  from `Box titleCount`. The list is capped by the schema at `ARTICLE_GAMES_MAX` (200) games, the
  API refuses more and a game that is not in the catalogue; the panel renders whatever order
  `gameIds` has. An adult game's cover is hidden from viewers who hide adult content, like every
  other cover on the page. A post without games shows no empty panel.
- **The games list is two columns and scrolls inside a height cap.** `.cards` is a two-column
  grid of 3:4 posters (hover: an accent ring and a 2px lift) capped at
  `--article-games-max-height` (`--article-games-max-height-sm` below `mediaSm`) with its own
  scroll; the `Box` around it takes `contentStyle` padding `--padding-x3`, so the scrollbar sits
  inside the panel instead of against the title. Two columns only fit because the side column is
  `--article-sidebar-width` (400px): `--news-sidebar-width` (300px) leaves only one card per row.
- **The side panel sticks below the header, not at the top of the scrollport.**
  `top: var(--container-padding-top)` is the container's own top padding (the header plus the
  gap), and it follows `.container_topMenu`/`.container_bare`. With `top: 0` the panel slid under
  the fixed header, which cut off the top of "The game in this article" as the page scrolled.
