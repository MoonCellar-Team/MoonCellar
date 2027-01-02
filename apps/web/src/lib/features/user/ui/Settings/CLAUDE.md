# Settings

The profile settings workspace on `/user/<name>/settings`, structured as a two-column split
workspace: a left sub-navigation rail (`Profile`: Public identity, Appearance, Profile blocks;
`Account`: Email & 2FA, Connections, Notifications, App, Danger zone) paired with a focused
editor pane on the right. Below `760px` container width, the sub-nav collapses into a horizontal
scrollable bar.

## Data

- The profile comes from `useAuthStore().profile`; the form is reset from it whenever it changes.
- Profile edits go through `useUpdateProfileMutation`, which batches the changed `displayName`,
  `description`, `avatar`, `background` and `settings` payload and re-reads the profile afterwards.
- Each form-backed pane (`Public identity`, `Appearance`, `Profile blocks`, `Notifications`) has
  its own `Reset` and `Save` footer and shows a dirty indicator dot in the sub-nav rail.
- Instant-action cards (`TwoFactorSettings`, `SteamAccount`, `RaAccount`, `GameDevices`, browser
  push notifications, `App`, `Delete account`) take effect immediately and do not use the form
  Save button.

## Rules and gotchas

- `userName` is immutable and never editable in Settings; it stays the login handle and profile
  URL (`/user/<userName>`). The optional custom `Name` field edits `displayName` (`PATCH
  /user/display-name/:userId`, max `DISPLAY_NAME_MAX_LENGTH = 40`), affecting only how the user
  is displayed on their profile and in comments (falling back to `userName` when blank).
- `SteamAccount` stays mounted even when another pane is active, and Settings auto-selects the
  `connections` pane whenever `openid.*` query parameters are present in `window.location.search`,
  so Steam OpenID callbacks always complete reliably.
- `settings` must stay a partial patch: the API merges it over the stored object, because
  `user.settings` is a Mixed field and assigning one key wipes the rest.
- `bgOpacity` lives in `user.settings`; the form keeps it as a percentage (0–100) and the
  `RangeSelector` previews through `settings.store`'s non-persisted `bgOpacityPreview`, cleared
  on unmount and on save.
- The adult-content toggle exists only when `useGeoStore` resolved and the country is not
  blocked; do not render it otherwise.

## Loading state

- `TwoFactorSettings` and `GameDevices` fetch on mount, so each holds a skeleton of its own block
  while its first query answers: a note line and button-shaped bars for two-factor, two device rows
  for game devices. The placeholder is gated by `useMinimumLoading(isLoading)` and announced once
  with `role="status"`, so the section never paints the off state or "No game devices yet" first
  and swaps it. A revisit renders from the React Query cache with no skeleton, and a refetch behind
  the data does not replace it.
- The Steam and RetroAchievements sections read `useAuthStore().profile` instead of a query, so
  they have no loading state of their own.

## Two-factor sign-in

`TwoFactorSettings` (`features/user/ui/TwoFactorSettings`) shows the current method and switches
between off, e-mail codes and an authenticator app:

- E-mail: `setup` sends a code, `confirm` enables the method.
- App: `setup` returns the secret and `otpauth://` URI, which the component renders as a QR code
  (`QRCodeSVG` from `qrcode.react`), and `confirm` enables it and returns the one-time backup
  codes, shown once.
- Off: `disable/request` sends a code for the e-mail method, then `disable` turns it off after
  the code.

A failed request is toasted by the agent interceptor; success is toasted by the component.
