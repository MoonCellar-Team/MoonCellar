#!/usr/bin/env bash
# Turnkey Disaster Recovery / Server Migration script for MoonCellar (Debian 12 / 13).
#
# Prerequisites on the fresh VPS before running:
#   1. /opt/mooncellar/rclone/rclone.conf   (Google Drive OAuth config with [gdrive] remote)
#   2. /root/.restic-password               (password for rclone:gdrive:MoonCellar-Backups/restic)
#
# Usage:
#   bash restore-server.sh [--snapshot latest|<id>] [--new-ip <IPv4>] [--skip-packages]
set -euo pipefail

SNAPSHOT="latest"
NEW_IP=""
SKIP_PACKAGES=0

while [ $# -gt 0 ]; do
  case "$1" in
    --snapshot) SNAPSHOT="$2"; shift 2 ;;
    --new-ip) NEW_IP="$2"; shift 2 ;;
    --skip-packages) SKIP_PACKAGES=1; shift ;;
    *) echo "Unknown arg: $1" >&2; exit 1 ;;
  esac
done

export RCLONE_CONFIG="/opt/mooncellar/rclone/rclone.conf"
export RESTIC_REPOSITORY="rclone:gdrive:MoonCellar-Backups/restic"
export RESTIC_PASSWORD_FILE="/root/.restic-password"

# Pinned Xray 26.11.9 digest (newer 26.12.31 breaks REALITY for older clients)
XRAY_IMAGE_PINNED="teddysun/xray@sha256:b3e117b834878d1e12f91e7b16270db104c2f0e5f0effbc0ece9088c473b5393"

if [ ! -f "$RCLONE_CONFIG" ]; then
  echo "ERROR: Missing $RCLONE_CONFIG" >&2
  exit 1
fi
if [ ! -f "$RESTIC_PASSWORD_FILE" ]; then
  echo "ERROR: Missing $RESTIC_PASSWORD_FILE" >&2
  exit 1
fi

if [ -z "$NEW_IP" ]; then
  NEW_IP="$(curl -4 -fsS --max-time 10 https://api.ipify.org || true)"
fi
echo "==> Target public IPv4: ${NEW_IP:-unknown}"

# 1. Install base packages
if [ "$SKIP_PACKAGES" -eq 0 ]; then
  echo "==> Installing base packages..."
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -qq
  apt-get install -y -qq \
    ca-certificates curl gnupg git jq nftables nginx certbot python3-certbot-nginx \
    cockpit restic rclone cron

  if ! command -v docker >/dev/null 2>&1; then
    echo "==> Installing Docker CE..."
    install -m 0755 -d /etc/apt/keyrings
    curl -fsSL https://download.docker.com/linux/debian/gpg -o /etc/apt/keyrings/docker.asc
    chmod a+r /etc/apt/keyrings/docker.asc
    CODENAME="$(. /etc/os-release && echo "$VERSION_CODENAME")"
    echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/debian ${CODENAME} stable" \
      > /etc/apt/sources.list.d/docker.list
    apt-get update -qq
    apt-get install -y -qq docker-ce docker-ce-cli containerd.io docker-compose-plugin
    systemctl enable --now docker
  fi
fi

# 2. Disable broken Debian 13 provider ssh-keygen.service (tries removed DSA key type)
if systemctl list-unit-files ssh-keygen.service >/dev/null 2>&1; then
  systemctl disable --now ssh-keygen.service 2>/dev/null || true
  systemctl reset-failed ssh-keygen.service 2>/dev/null || true
fi

# 3. Restore latest restic snapshot to staging directory
STAGE="$(mktemp -d /tmp/mc-restore-XXXXXX)"
trap 'rm -rf "$STAGE"' EXIT
echo "==> Restoring restic snapshot '${SNAPSHOT}' into ${STAGE}..."
restic restore "$SNAPSHOT" --target "$STAGE"

# 4. Copy host configs & state into place
echo "==> Restoring host configs..."
mkdir -p /opt/mooncellar/infra/prometheus /opt/mooncellar/rclone \
  /opt/mooncellar/mail-dkim /opt/mooncellar/mail-relay /opt/mooncellar/play \
  /opt/xray /var/www/sub /etc/nginx/conf.d /etc/cockpit /etc/letsencrypt \
  /root/Backups/backups /root/Backups/restore-kit /root/mongodb /root/grafana /root/prometheus

copy_if_exists() {
  local src="${STAGE}$1" dst="$1"
  if [ -d "$src" ]; then
    cp -a "${src}/." "${dst}/"
  elif [ -f "$src" ]; then
    mkdir -p "$(dirname "$dst")"
    cp -a "$src" "$dst"
  fi
}

for p in \
  /opt/mooncellar/infra/.env \
  /opt/mooncellar/infra/prometheus/metrics_token \
  /opt/mooncellar/mail-dkim \
  /opt/mooncellar/mail-relay \
  /opt/mooncellar/play \
  /opt/xray \
  /var/www/sub \
  /etc/nginx/nginx.conf \
  /etc/nginx/cloudflare-real-ip.conf \
  /etc/nginx/conf.d \
  /etc/cockpit \
  /etc/letsencrypt \
  /etc/systemd/system/cloudflare-origin.service \
  /usr/local/sbin/cloudflare-origin-firewall \
  /etc/cron.d/vpn-backup \
  /root/Backups/backup.sh \
  /root/grafana; do
  copy_if_exists "$p"
done

# Append authorized_keys without clobbering current root access
if [ -f "${STAGE}/root/.ssh/authorized_keys" ]; then
  mkdir -p /root/.ssh
  chmod 700 /root/.ssh
  touch /root/.ssh/authorized_keys
  while IFS= read -r key; do
    [ -n "$key" ] && grep -qxF "$key" /root/.ssh/authorized_keys || echo "$key" >> /root/.ssh/authorized_keys
  done < "${STAGE}/root/.ssh/authorized_keys"
  chmod 600 /root/.ssh/authorized_keys
fi

# Restore root crontab
if [ -f "${STAGE}/var/spool/cron/crontabs/root" ]; then
  crontab "${STAGE}/var/spool/cron/crontabs/root"
fi
chmod 700 /root/Backups/backup.sh 2>/dev/null || true

# Update VPN REALITY IP in subscription file if NEW_IP is known
SUB_FILE="/var/www/sub/5b927bc26ea66422c9c6458d6797daba"
if [ -n "$NEW_IP" ] && [ -f "$SUB_FILE" ]; then
  echo "==> Updating REALITY server IP in ${SUB_FILE} to ${NEW_IP}..."
  base64 -d "$SUB_FILE" \
    | sed -E "s/@([0-9]{1,3}\.){3}[0-9]{1,3}:2087/@${NEW_IP}:2087/g" \
    | base64 -w 0 > "${SUB_FILE}.tmp"
  mv "${SUB_FILE}.tmp" "$SUB_FILE"
  chmod 644 "$SUB_FILE"
fi

# 5. Clone/sync infra repo files if docker-compose.prod.yml is not present yet
if [ ! -f /opt/mooncellar/infra/docker-compose.prod.yml ]; then
  echo "==> NOTE: /opt/mooncellar/infra/docker-compose.prod.yml not found yet."
  echo "    Update GitHub secret SSH_HOST -> ${NEW_IP} and run CI workflow, OR copy infra/ from the MoonCellar repo."
fi

# 6. Docker network + standalone containers (Xray pinned + Portainer)
docker network inspect mooncellar >/dev/null 2>&1 || docker network create mooncellar

echo "==> Starting pinned Xray (26.11.9)..."
docker pull "$XRAY_IMAGE_PINNED"
docker rm -f xray 2>/dev/null || true
docker run -d \
  --name xray \
  --restart unless-stopped \
  -p 127.0.0.1:10000:10000 \
  -p 127.0.0.1:10001:10001 \
  -p 2087:10002 \
  -v /opt/xray/config.json:/etc/xray/config.json \
  "$XRAY_IMAGE_PINNED"

echo "==> Starting Portainer..."
docker volume inspect portainer_data >/dev/null 2>&1 || docker volume create portainer_data
docker rm -f portainer 2>/dev/null || true
docker run -d \
  --name portainer \
  --restart always \
  -p 127.0.0.1:9443:9443 \
  -v /var/run/docker.sock:/var/run/docker.sock \
  -v portainer_data:/data \
  portainer/portainer-ce:lts

# 7. Start mooncellar-infra stack & restore MongoDB dumps (if compose file is present)
if [ -f /opt/mooncellar/infra/docker-compose.prod.yml ]; then
  echo "==> Starting mooncellar-infra stack..."
  (cd /opt/mooncellar/infra && docker compose -f docker-compose.prod.yml up -d)

  echo "==> Waiting for MongoDB..."
  for _ in $(seq 1 30); do
    if docker exec mongodb mongosh --quiet --eval "db.runCommand({ ping: 1 }).ok" >/dev/null 2>&1; then
      break
    fi
    sleep 2
  done

  MONGO_DUMP_DIR="$(find "${STAGE}/tmp" -maxdepth 2 -type d -name 'mongo' 2>/dev/null | head -n 1 || true)"
  if [ -n "$MONGO_DUMP_DIR" ]; then
    for DB in games game; do
      if [ -f "${MONGO_DUMP_DIR}/${DB}.archive" ]; then
        echo "==> Restoring MongoDB database '${DB}'..."
        docker exec -i mongodb sh -c \
          'mongorestore --drop --archive -u "$MONGO_INITDB_ROOT_USERNAME" -p "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin' \
          < "${MONGO_DUMP_DIR}/${DB}.archive"
      fi
    done
  fi

  echo "==> Triggering rclone-http background dir-cache warmup..."
  sleep 2
  # shellcheck disable=SC1091
  set -a; source /opt/mooncellar/infra/.env; set +a
  docker exec rclone-http rclone rc \
    --rc-user "${RCLONE_S3_ID}" --rc-pass "${RCLONE_S3_KEY}" \
    vfs/refresh recursive=true _async=true 2>/dev/null || true
fi

# 8. Enable firewall, Cockpit, and Nginx
echo "==> Configuring Nginx, Cockpit, and Cloudflare origin firewall..."
rm -f /etc/nginx/sites-enabled/default
mkdir -p /var/cache/nginx-cdn
chown www-data:root /var/cache/nginx-cdn
nginx -t
systemctl enable --now nginx
systemctl reload nginx

systemctl enable --now cockpit.socket
if [ -f /etc/systemd/system/cloudflare-origin.service ]; then
  chmod +x /usr/local/sbin/cloudflare-origin-firewall
  systemctl daemon-reload
  systemctl enable --now cloudflare-origin.service
fi

echo ""
echo "================================================================="
echo "Restore complete! Next manual steps:"
echo "  1. Update Cloudflare DNS A-records -> ${NEW_IP}"
echo "  2. Update GitHub repo secret SSH_HOST -> ${NEW_IP}"
echo "  3. Trigger GitHub Actions 'CI' workflow on main (deploys web/api/game/docs/storybook)"
echo "  4. Refresh VPN subscription on clients (REALITY IP updated to ${NEW_IP})"
echo "================================================================="
