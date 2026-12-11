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
- **`useHideAdult()` fails closed and stays true until the auth store hydrates**, so a gated page
  briefly shows `ContentUnavailable` for a consenting viewer during hydration, then resolves. Do
  not replace it with a `typeof window` check to avoid that flash — that is how the profile page
  ended up rendering differently on the server and the client.
- **Admins pass the gate.** `AdultGate` reads `useAuthStore((s) => s.isAdmin)`, which is what keeps
  `/admin` previews usable; `GamePage` applies the same exception inline.
- `AdultConsentSync` invalidates every query when content becomes visible, because the first
  responses of a session were fetched without consent.

## Storybook

No stories: `AdultConsentSync` renders nothing, and `AdultGate` is a conditional wrapper whose both
branches are documented by `ContentUnavailable`.
