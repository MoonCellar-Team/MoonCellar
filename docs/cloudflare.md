# Cloudflare

Status: **prepared, not enabled.** DNS for `mooncellar.space` still points straight at the
origin (`31.57.201.233`, nameservers `ns1.spaceweb.ru`, `ns2.spaceweb.ru`, `ns3.spaceweb.pro`,
`ns4.spaceweb.pro`). Cloudflare cannot be configured from this repository until the zone exists
in a Cloudflare account and the registrar at spaceweb.ru uses Cloudflare's nameservers.

## What the repository prepares

- `infra/nginx/cloudflare-real-ip.conf` lists the Cloudflare edge ranges and trusts
  `CF-Connecting-IP` only from them. `infra/nginx/mooncellar.conf` includes it at the top.
- The infra deploy refreshes that list from `https://www.cloudflare.com/ips-v4` and
  `ips-v6` into `/etc/nginx/cloudflare-real-ip.conf` before `nginx -t`; when the download fails
  it keeps the committed list, so a deploy never loses real-IP support.
- `GET /games/:gameId/related` answers with
  `Cache-Control: public, max-age=60, s-maxage=600, stale-while-revalidate=600`, so an edge cache
  can keep the catalogue's related-games block for ten minutes without hiding an edit for longer.

Real-IP trust is safe before the zone is proxied: a direct request does not arrive from a
Cloudflare address, so its `CF-Connecting-IP` header is ignored and nginx keeps using the socket
address.

## Why this matters

The API decides two things from the client address:

- per-IP rate limits in `shared/throttle.ts` (`docs/rate-limits.md`), and
- the GeoIP adult-content block in `getClientGeo`.

Behind Cloudflare without `real_ip`, both see a Cloudflare edge address. Every visitor then shares
one rate-limit bucket and one country, and a client can forge `CF-Connecting-IP` to choose its
own country. `trust proxy` stays `1` (`apps/api/CLAUDE.md`); do not raise it.

## Enabling the zone

1. Create the Cloudflare zone for `mooncellar.space` and import the existing records. Keep MX,
   TXT (SPF, DKIM, DMARC, verification) as they are; changing them breaks mail.
2. Proxy the records that serve the app: `mooncellar.space`, `www`, `api`, `game`, `play`,
   `status`, `docs`, `storybook`, and the admin hosts only if they must stay reachable. Leave
   records for other services DNS-only until they are checked.
3. Set SSL/TLS mode to **Full (strict)**. The origin already serves a valid Let's Encrypt
   certificate covering every `server_name`, and Flexible would make Cloudflare talk plain HTTP
   to an HTTPS-only origin.
4. Disable Rocket Loader and any HTML minification for the app; Next's hydration is sensitive to
   rewritten scripts.
5. Change the nameservers at spaceweb.ru to the pair Cloudflare assigns, then wait for
   propagation. Rollback is the old four nameservers from the paragraph above.

## Edge rules

Keep the first week conservative: **do not cache HTML.** Next already caches pages in the origin's
ISR store, and a cookie-aware edge cache for a signed-in layout is not worth the risk.

- Cache rule: eligible for cache only `/games/*/related`, `/img/*` and `/_next/static/*`.
- Bypass cache for everything else, including `/api/*`, `/socket.io/*`, login, admin and the
  status hub.
- Bot Fight Mode on. Managed WAF rules on, starting in log mode so a block is visible before it
  takes effect.
- Rate limit: the game pages and `/games/*/related`, about 60 requests per minute per IP, action
  block for 10 minutes. The incident that motivated this was a crawler at roughly 0.4 requests
  per second, so the limit is a ceiling for bursts, not a replacement for the query's own
  `maxTimeMS`, in-flight cap and cache.
- WebSockets: Cloudflare proxies them; keep `/socket.io/` out of every cache and rate-limit rule
  that would cut a long-polling connection.

## Origin firewall

Only after the proxied zone answers correctly, restrict the origin's 80/443 to the same
Cloudflare ranges, keeping SSH open. With UFW that is a list of `ufw allow from <range> to any
port 80,443 proto tcp` rules; without it, the host firewall is the only thing between the
internet and the origin, and the real-IP include does not block direct requests. Do not enable
this while the zone is still DNS-only, or the site disappears.

## Verifying

- `dig +short NS mooncellar.space` shows the Cloudflare pair.
- `curl -sI https://mooncellar.space | grep -i -E 'server|cf-ray'` shows `server: cloudflare`
  and a `cf-ray` header.
- The origin's nginx access log shows the visitor's address, not a Cloudflare one.
- `curl -s https://mooncellar.space/api/geo` answers the visitor's country; a wrong answer means
  real-IP is not applied.
- Sign in, open a game page, open the discussion tab and confirm the socket connects.

## Rollback

Set the registrar's nameservers back, or pause Cloudflare in the dashboard (traffic returns to
the origin directly). The nginx include is harmless in either state, so no deploy is needed to
roll back.
