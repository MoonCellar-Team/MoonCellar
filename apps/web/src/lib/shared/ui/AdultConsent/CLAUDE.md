# AdultConsent

Two pieces of the adult-content gate, neither of them visible on its own: `AdultConsentSync` tells
the API what the client decided, and `AdultGate` swaps a page's content for `ContentUnavailable`
when the viewer may not see it.

## When to use

- `AdultConsentSync` — mounted once in `src/app/layout.tsx`, next to `GeoInit`. It mirrors
  `useHideAdult()` into `shared/api/adult-consent.api.ts`; the request interceptor then sends
  `x-adult-consent: 1`, and the API filters every request without it.
- `AdultGate` — around a page whose record carries `isAdult` (a character page). A game page does
  the same inline in `GamePage`, because it also has to hide the hero, the art and the controls.

## API

| Component           | Props                    | Renders                            |
| ------------------- | ------------------------ | ---------------------------------- |
| `AdultConsentSync`  | —                        | nothing                            |
| `AdultGate`         | `isAdult: boolean` children | children, or `ContentUnavailable` |

## Usage

```tsx
<AdultGate isAdult={!!character.isAdult}>
  <CharacterPage character={character} games={games} />
</AdultGate>
```

## Rules and gotchas

- **A request without `x-adult-consent` is filtered by the API, so the server render always sees the
  safe catalogue.** `AdultConsentSync` cannot change that; it only affects requests made from the
  browser after the store hydrates. A page whose content is adult has to gate itself instead of
  relying on the fetch.
- **The gate has three states, and `Restricted` is only the last one.** `useAdultContentState()`
  returns `pending` until the auth store hydrates and `/api/geo` answers, `hidden` after that when
  the setting is off or the region is blocked, and `allowed` otherwise (admins always). A `pending`
  page renders `AdultGateLoading`, never `ContentUnavailable`: `useHideAdult()` fails closed, so
  gating on it directly put the "Restricted" block on a consenting viewer's screen for a moment
  before the store hydrated — the flash users reported.
- **Admins are not an exception.** The gate reads only the setting and the region: an admin whose
  account has "Show adult content" off sees the same restriction block as anyone else, and an admin
  who needs to look at the content turns the setting on. `/admin` is a separate route (`GameEditPage`)
  and does not render `GamePage`, so moderation does not depend on the exception.
- `AdultConsentSync` invalidates every query when content becomes visible, because the first
  responses of a session were fetched without consent.

## Storybook

No stories: `AdultConsentSync` renders nothing, and `AdultGate` is a conditional wrapper whose both
branches are documented by `ContentUnavailable`.
