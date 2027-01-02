#!/usr/bin/env bash
# Daily backup of MoonCellar MongoDB + full host infrastructure to Google Drive via restic + rclone.
# Installed at: /root/Backups/backup.sh
# Cron:         0 1 * * * /root/Backups/backup.sh >> /root/Backups/backup.log 2>&1
set -euo pipefail

export RCLONE_CONFIG="/opt/mooncellar/rclone/rclone.conf"
export RESTIC_REPOSITORY="rclone:gdrive:MoonCellar-Backups/restic"
export RESTIC_PASSWORD_FILE="/root/.restic-password"

BACKUP_ROOT="/root/Backups/backups"
RESTORE_KIT_REMOTE="gdrive:MoonCellar-Backups/restore-kit"
TIMESTAMP="$(date +"%Y-%m-%d_%H-%M-%S")"
TMP_DUMP="$(mktemp -d /tmp/mooncellar-backup-XXXXXX)"
trap 'rm -rf "$TMP_DUMP"' EXIT

mkdir -p "$BACKUP_ROOT"

echo "[$(date -Is)] Starting MoonCellar full backup..."

# 1. Local compressed MongoDB dumps (prod databases: games + game)
for DB in games game; do
  docker exec mongodb sh -c \
    'mongodump --quiet -u "$MONGO_INITDB_ROOT_USERNAME" -p "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin --db="'"$DB"'" --archive --gzip' \
    > "${BACKUP_ROOT}/${TIMESTAMP}_${DB}.archive.gz"
done

# Keep only last 7 days of local archives (14 files = 7 days * 2 DBs)
find "$BACKUP_ROOT" -maxdepth 1 -type f -name '*.archive.gz' -mtime +7 -delete

# 2. Uncompressed temp MongoDB dumps for optimal restic deduplication & zstd compression
mkdir -p "${TMP_DUMP}/mongo"
for DB in games game; do
  docker exec mongodb sh -c \
    'mongodump --quiet -u "$MONGO_INITDB_ROOT_USERNAME" -p "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin --db="'"$DB"'" --archive' \
    > "${TMP_DUMP}/mongo/${DB}.archive"
done

# 3. Host metadata manifest (pinned container digests, versions, cron, systemd)
{
  echo "timestamp=$(date -Is)"
  echo "hostname=$(hostname -f 2>/dev/null || hostname)"
  echo "public_ip=$(curl -4 -fsS --max-time 5 https://api.ipify.org 2>/dev/null || echo unknown)"
  echo "os=$(grep -m1 '^PRETTY_NAME=' /etc/os-release | cut -d= -f2-)"
  echo "xray_image=$(docker inspect xray --format '{{.Config.Image}}' 2>/dev/null || echo none)"
  echo "portainer_image=$(docker inspect portainer --format '{{.Config.Image}}' 2>/dev/null || echo none)"
  echo "--- docker ps ---"
  docker ps --format '{{.Names}}\t{{.Image}}\t{{.Status}}'
} > "${TMP_DUMP}/host-manifest.txt"

# 4. Collect all existing host-level paths (skip missing paths safely)
BACKUP_PATHS=(
  "${TMP_DUMP}"
  "/opt/mooncellar/infra/.env"
  "/opt/mooncellar/infra/prometheus/metrics_token"
  "/opt/mooncellar/rclone"
  "/opt/mooncellar/mail-dkim"
  "/opt/mooncellar/mail-relay"
  "/opt/mooncellar/play"
  "/opt/xray"
  "/var/www/sub"
  "/etc/nginx/nginx.conf"
  "/etc/nginx/cloudflare-real-ip.conf"
  "/etc/nginx/conf.d"
  "/etc/cockpit"
  "/etc/letsencrypt"
  "/etc/systemd/system/cloudflare-origin.service"
  "/usr/local/sbin/cloudflare-origin-firewall"
  "/etc/cron.d/vpn-backup"
  "/var/spool/cron/crontabs/root"
  "/root/Backups/backup.sh"
  "/root/grafana"
  "/root/.ssh/authorized_keys"
)

EXISTING_PATHS=()
for p in "${BACKUP_PATHS[@]}"; do
  if [ -e "$p" ]; then
    EXISTING_PATHS+=("$p")
  fi
done

# 5. Push encrypted snapshot (MongoDB + full host infra) to Google Drive via restic
restic backup \
  --compression auto \
  --tag mooncellar-daily \
  --tag full-infra \
  "${EXISTING_PATHS[@]}"

# 6. Retention: 7 daily + 4 weekly snapshots in Google Drive
restic forget \
  --keep-daily 7 \
  --keep-weekly 4 \
  --prune

# 7. Sync unencrypted DR restore kit (NO SECRETS) to Google Drive for emergency bootstrap
KIT_DIR="/root/Backups/restore-kit"
if [ -d "$KIT_DIR" ]; then
  rclone copy "$KIT_DIR" "$RESTORE_KIT_REMOTE" --config "$RCLONE_CONFIG"
fi

echo "[$(date -Is)] Backup finished successfully."
