#!/bin/sh
set -eu

CONF=${CLOUDFLARE_RANGES:-/etc/nginx/cloudflare-real-ip.conf}

if [ ! -r "$CONF" ]; then
  echo "cloudflare-origin: $CONF is missing, the firewall is unchanged"
  exit 0
fi

V4=$(sed -n 's/^set_real_ip_from \([0-9A-Fa-f:.]*\/[0-9]\{1,3\}\);$/\1/p' "$CONF" | grep -v ':')
V6=$(sed -n 's/^set_real_ip_from \([0-9A-Fa-f:.]*\/[0-9]\{1,3\}\);$/\1/p' "$CONF" | grep ':')

if [ -z "$V4" ] || [ -z "$V6" ]; then
  echo "cloudflare-origin: $CONF has no complete edge range list, the firewall is unchanged"
  exit 1
fi

TMP=$(mktemp)
trap 'rm -f "$TMP"' EXIT

{
  if nft list table inet cloudflare >/dev/null 2>&1; then
    echo "delete table inet cloudflare"
  fi
  echo "table inet cloudflare {"
  printf '  set cf4 {\n    type ipv4_addr\n    flags interval\n    elements = { %s }\n  }\n' \
    "$(printf '%s\n' "$V4" | paste -sd, - | sed 's/,/, /g')"
  printf '  set cf6 {\n    type ipv6_addr\n    flags interval\n    elements = { %s }\n  }\n' \
    "$(printf '%s\n' "$V6" | paste -sd, - | sed 's/,/, /g')"
  echo "  chain input {"
  echo "    type filter hook input priority -10; policy accept;"
  echo "    ct state established,related accept"
  echo "    tcp dport 80 accept"
  echo "    tcp dport 443 ip saddr @cf4 accept"
  echo "    tcp dport 443 ip6 saddr @cf6 accept"
  echo "    tcp dport 443 drop"
  echo "  }"
  echo "}"
} > "$TMP"

nft -f "$TMP"
echo "cloudflare-origin: HTTPS accepts only Cloudflare edge addresses"
