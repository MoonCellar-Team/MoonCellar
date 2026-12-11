# ContentUnavailable

The "this exists but you may not see it" block of an adult game or character page. It fills the
page with the shared `EmptyState page` shape: the `Restricted` eyebrow, the lock figure, the title,
one line of explanation and a link back to the catalogue.

## When to use

- A game page whose game is adult and whose viewer cannot see adult content — `GamePage` returns it
  before the hero, so the page shows the header and this block and nothing else.
- A character page behind `AdultGate`, when the character appears in an adult game.
- Not for a missing record: that is `notFound()`, and the page answers 404. This block is a 200 with
  `noindex`, because the URL has to stay reachable for a viewer whose settings allow it.

## API

No props, no state, no data. It renders the same block wherever it is placed and takes its height
from `--page-height-available`.

## Usage

```tsx
import { ContentUnavailable } from "@/src/lib/shared/ui/ContentUnavailable";

if (isAdult && hideAdult) return <ContentUnavailable />;
```

## Rules and gotchas

- **Keep the `noindex` in the route's metadata next to it.** The block hides the content from the
  reader, not from a crawler; the page's `generateMetadata` sets `robots: { index: false }` for an
  adult record, and dropping one half leaves the other meaningless.
- **The page decides.** This component never reads `useHideAdult()` itself, so the same block can
  serve any future "restricted" reason; the caller passes the condition.
- It is `"use client"` only because `EmptyState` and `Box` are consumed from client trees; a
  server component page can still render it through the route's own wrapper without pulling in
  state.
