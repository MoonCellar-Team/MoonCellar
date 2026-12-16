# Cloudflare

Status: **enabled.** Since 2026-12-11 the zone for `mooncellar.space` lives in Cloudflare and the
registrar at spaceweb.ru uses the Cloudflare nameservers `elijah.ns.cloudflare.com` and
`uma.ns.cloudflare.com`, so every public host is proxied through the edge.

## What the repository prepares

- `infra/nginx/cloudflare-real-ip.conf` lists the Cloudflare edge ranges and trusts
  `CF-Connecting-IP` only from them. `infra/nginx/mooncellar.conf` includes it at the top.
- The infra deploy refreshes that list from `https://www.cloudflare.com/ips-v4` and
  `ips-v6` into `/etc/nginx/cloudflare-real-ip.conf` before `nginx -t`; when the download fails
  it keeps the committed list, so a deploy never loses real-IP support.
- `GET /games/:gameId/related` answers with
  `Cache-Control: public, max-age=60, s-maxage=600, stale-while-revalidate=600`, so an edge cache
  can keep the catalogue's related-games block for ten minutes without hiding an edit for longer.
- `infra/firewall/cloudflare-origin.sh` and `cloudflare-origin.service` build an `nftables` table
  that accepts HTTPS only from the same ranges; the infra deploy installs and starts the unit.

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

## The zone as configured

- Proxied hosts: `mooncellar.space`, `www`, `api`, `game`, `play`, `status`, `docs`, `storybook`,
  `grafana`, `portainer`, `cockpit`, `vpn`, `mail`, `git`, `cdn`. `cockpit` answers only through the
  zone (its socket is bound to `127.0.0.1`, see below); `portainer` is an admin panel that still
  answers from the internet, and moving it behind Cloudflare Access or the VPN is task I3.
- SSL/TLS mode **Full (strict)**, Always Use HTTPS on. Rocket Loader and HTML/CSS/JS minification
  stay off: Next's hydration is sensitive to rewritten scripts.
- Managed WAF: the Cloudflare Managed Free Ruleset is executed from the
  `http_request_firewall_managed` entrypoint with `overrides.action: log`, so a match is written to
  Security Events before it blocks anything.
- Bot Fight Mode must be switched on in the dashboard (Security → Bots). The API token answers
  `10000 Authentication error` on `GET /zones/{id}/bot_management`, so bot settings stay
  dashboard-only until the token includes Bot Management read/write permission.
- **AI crawler controls also cover verified search engines.** The account-level
  "Cloudflare Bot Management rules for all plans" ruleset runs in the `http_request_sbfm`
  phase. When AI training is set to block, Cloudflare refuses mixed-use search crawlers
  (Googlebot, Bingbot) as well as pure AI crawlers. The site symptom is Google Search
  Console reporting `Sitemap could not be read` / `General HTTP error`, Cloudflare Security
  Events showing `securitySource: firewallManaged`, `verifiedBotCategory: Search Engine
Crawler` and `originResponseStatus: 0` for `/sitemap.xml`, while a plain `curl` answers
  `200`. The dashboard fix (Security → Settings → Bot traffic → AI Crawler and Agent access
  policies) is Search allow, Training **Disallow AI Training**, not `Block AI bots`; keep
  Bot Preference Sync on. Until the token can change that policy, a custom WAF skip rule in
  the `http_request_firewall_custom` entrypoint ruleset
  `ee399822381b42549ca85f8f16f391a7` (rule `c01bd3b4fcd646159a5c9b0fe5d381b1`, created
  2026-12-14) bypasses `http_request_sbfm` for
  `cf.verified_bot_category eq "Search Engine Crawler"`. Do not disable it while AI training
  is set to block, or Googlebot and Bingbot get `403` again.

### Edge rules

Keep the first weeks conservative: **do not cache HTML.** Next already caches pages in the
origin's ISR store, and a cookie-aware edge cache for a signed-in layout is not worth the risk.

- Cache rule: cache only `/_next/static/*`, `/images/*` and `/games/*/related`. Everything else is
  bypassed by a second rule whose expression is the **negation** of that list.
- The `cdn.mooncellar.space` host (the Google Drive image origin from
  [`storage-drive.md`](storage-drive.md)) is not covered by those two site-host rules and has its
  own cache rule, `http.host eq "cdn.mooncellar.space"` → cache eligible. It respects the nginx
  block's `Cache-Control: public, max-age=86400, stale-while-revalidate=604800`; a longer Edge TTL
  is fine because object URLs are content-addressed.
- The catch-all `expression: true` rule does not work here: it wins over the earlier cache rule and
  returns `cf-cache-status: DYNAMIC` for statics that should be hits. Express the bypass as
  `not (<cacheable list>)` instead.
- Rate limit: game pages and `/games/*/related` on the site hosts, 10 requests per 10 seconds per
  IP, action block for 10 seconds. The Free plan allows no other period, mitigation timeout or
  `matches` operator; the API answers `not entitled to use the period 60` and
  `the use of operator Matches is not allowed` otherwise.
- **The rate-limit rule must not match `game.mooncellar.space`.** The game service's own throttler
  is the limit for that host; while the edge rule covered it, a port sync answered `429` on every
  request and the origin log showed none of them, because an edge rule answers before nginx ever
  sees the request.
- WebSockets: Cloudflare proxies them; keep `/socket.io/` out of every cache and rate-limit rule
  that would cut a long-polling connection.

### Origin firewall

Only after the proxied zone answers correctly, the origin's 443 accepts the Cloudflare ranges and
answers `drop` to everything else; port 80 stays open because Let's Encrypt renews through the
HTTP-01 challenge that certbot writes into the nginx config. SSH is untouched.

- `/usr/local/sbin/cloudflare-origin-firewall` is installed from `infra/firewall/cloudflare-origin.sh`
  and rebuilds the `inet cloudflare` table from `/etc/nginx/cloudflare-real-ip.conf` on every
  infra deploy.
- `cloudflare-origin.service` (oneshot, enabled) reapplies the table on boot.
- A proxied host whose certificate is incomplete is the failure this exposes: the edge answers
  `526` only after Full (strict) is on. The infra deploy derives the certificate domain list from
  the `server_name` lines of `infra/nginx/mooncellar.conf` and runs
  `certbot --renew-with-new-domains`, which replaces the SAN list, so a host missing from that file
  loses its name on the next deploy. `www` was missing until 2026-12-11 and answered `526` after
  the switch to Full (strict); declare the host in `server_name` before proxying it.

### Admin panels

A panel that has its own web server must not answer on the origin's public address, or the edge
policy is only cosmetic. Cockpit is bound to loopback by a systemd drop-in:

- `infra/cockpit/cockpit.socket.d-listen.conf` is installed to
  `/etc/systemd/system/cockpit.socket.d/listen.conf` by the infra deploy; the empty
  `ListenStream=` clears the packaged `9090`, so the socket listens on `127.0.0.1:9090` only.
- nginx proxies `cockpit.mooncellar.space` to that address, so the panel is reachable as
  `https://cockpit.mooncellar.space` and nowhere else; `http://<origin-ip>:9090` is refused.
- A second admin server needs its own drop-in of the same shape; adding an `nftables` rule would
  also work but would have to accept loopback for the nginx proxy.

### Host-level server blocks

- **A host outside the stack is served by a file the infra deploy never writes**, such as
  `/etc/nginx/conf.d/ray.conf` for `vpn.mooncellar.space`: the VLESS subscription file at
  `/var/www/sub/<token>` and the Xray WebSocket path on `127.0.0.1:10000`.
- **Its name must stay in the `server_name` list of `infra/nginx/mooncellar.conf`, or the next
  deploy drops it from the certificate.** The deploy builds the SAN list from those lines only
  (`certbot --renew-with-new-domains` replaces the set), so a host whose block lives outside the
  repository lost its name on 2026-12-11 and answered `526` until it was added back. Declare the
  name there even when the 443 block belongs to another file.

## Verification

- `dig +short NS mooncellar.space` shows the Cloudflare pair.
- `curl -sI https://mooncellar.space | grep -i -E 'server|cf-ray'` shows `server: cloudflare`
  and a `cf-ray` header.
- The origin's nginx access log shows the visitor's address, not a Cloudflare one.
- `curl -s https://mooncellar.space/api/geo` answers the visitor's country; a wrong answer means
  real-IP is not applied.
- `curl -sI https://mooncellar.space/_next/static/<any chunk>.js` shows `cf-cache-status: HIT` on
  the second request; `/` and `/api/*` stay `DYNAMIC`.
- `curl -sI https://cdn.mooncellar.space/<folder>/<key>` shows `cf-cache-status: HIT` on the
  second request for an existing Drive image, and the origin's `rclone-http` log is silent on
  the repeated request.
- A Googlebot user agent on `curl` from a non-Google address answers `200` even while real
  crawlers are blocked, because only verified bots are refused. Check Cloudflare Security
  Events for `firewallManaged` blocks with `verifiedBotCategory: Search Engine Crawler` on
  `/sitemap.xml` instead; after the skip rule above the event count for that combination must
  stay `0`.
- Direct requests to `31.57.201.233:443` are dropped, while port 80 still answers the redirect.
- Sign in, open a game page, open the discussion tab and confirm the socket connects.
- **SSH reaches the origin by `ssh.mooncellar.space` or `31.57.201.233`, never by the proxied
  name**: `ssh root@mooncellar.space` resolves to a Cloudflare edge address and port 22 times out,
  because the edge proxies only HTTP(S) ports. `ssh.mooncellar.space` is the DNS-only record kept
  for this, so it must stay unproxied.

## Rollback

Pause Cloudflare in the dashboard (traffic then reaches the origin directly) and disable the
firewall, because a paused zone bypasses the edge and the origin would drop the direct requests:

```
systemctl disable --now cloudflare-origin.service
```

The nginx include and the firewall files are harmless in a DNS-only zone, so no deploy is needed
to roll back. The nameservers at spaceweb.ru are the last resort: the old pair is
`ns1.spaceweb.ru`, `ns2.spaceweb.ru`, `ns3.spaceweb.pro`, `ns4.spaceweb.pro`.
