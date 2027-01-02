# Перенос сервера и аварийное восстановление (Disaster Recovery)

Полная инструкция по развёртыванию MoonCellar (сайт, API, игра, мониторинг, почта, CDN, Cockpit, Portainer, VPN) на чистом Debian 12/13 VPS на основе реального переезда **02.01.2027** (`31.57.201.233` → `13.140.94.192`).

---

## 1. Что и куда бэкапится автоматически

Ежедневно в `01:00 UTC` cron (`/root/Backups/backup.sh`, копия в репо: `infra/scripts/backup.sh`) отправляет зашифрованный инкрементальный бэкап в Google Drive (`gdrive:MoonCellar-Backups/restic`) через **restic + rclone** (хранятся 7 дневных и 4 недельных снапшота):

- **MongoDB** (прод-базы `games` и `game` + локальные 7-дневные `.archive.gz` в `/root/Backups/backups/`)
- **Секреты и конфиги инфры:** `/opt/mooncellar/infra/.env`, `/opt/mooncellar/infra/prometheus/metrics_token`, `/opt/mooncellar/rclone/rclone.conf`, `/opt/mooncellar/mail-dkim`, `/opt/mooncellar/mail-relay`, `/opt/mooncellar/play`
- **Nginx и TLS:** `/etc/nginx/nginx.conf`, `/etc/nginx/cloudflare-real-ip.conf`, `/etc/nginx/conf.d/*` (`mooncellar.conf`, `bot-ratelimit.conf`, `ray.conf`, `xhttp.conf`), `/etc/letsencrypt`
- **VPN (Xray):** `/opt/xray/config.json`, `/var/www/sub/*`, `/etc/cron.d/vpn-backup`
- **Cockpit и фаервол:** `/etc/cockpit/*` (`cockpit.conf`, `disallowed-users`), `/etc/systemd/system/cloudflare-origin.service`, `/usr/local/sbin/cloudflare-origin-firewall`
- **Мониторинг и доступ:** `/root/grafana`, `/root/.ssh/authorized_keys`, `/root/Backups/backup.sh`, root crontab
- **Манифест хоста:** `host-manifest.txt` с точными digest-версиями `xray` и `portainer`.

Отдельно в **незашифрованную** папку `gdrive:MoonCellar-Backups/restore-kit/` (без секретов) автоматически копируются:
- `README-RESTORE.md` (эта инструкция)
- `restore-server.sh` (скрипт автовосстановления)
- `backup.sh` (скрипт бэкапа)

### Два файла, которые нужно хранить локально / в менеджере паролей
Чтобы расшифровать `restic`-бэкап с нуля, нужны только 2 секрета:
1. Пароль от restic-репозитория (`/root/.restic-password`)
2. Конфиг Google Drive для rclone (`/opt/mooncellar/rclone/rclone.conf`) — либо можно заново сгенерировать через `rclone config` (remote с именем `gdrive`).

---

## 2. Быстрое развёртывание на чистом Debian 12/13 VPS

### Шаг 1. Подготовка нового сервера
Рекомендуемые ресурсы: **4+ vCPU, 16 GB RAM, 80+ GB NVMe, Debian 12 или 13**.

1. Зайдите на новый VPS по SSH под `root` и добавьте свой SSH-ключ в `/root/.ssh/authorized_keys` (а также deploy-ключ GitHub Actions — он же восстановится из бэкапа).
2. Положите на сервер два секрета:
   ```bash
   mkdir -p /opt/mooncellar/rclone
   # Скопируйте локальный rclone.conf в /opt/mooncellar/rclone/rclone.conf (chmod 600)
   # Положите пароль restic в /root/.restic-password (chmod 600)
   ```
3. Установите `rclone` и скачайте DR-комплект с Google Drive (или возьмите `infra/scripts/restore-server.sh` из репозитория):
   ```bash
   apt-get update && apt-get install -y rclone
   rclone copy gdrive:MoonCellar-Backups/restore-kit /root/Backups/restore-kit \
     --config /opt/mooncellar/rclone/rclone.conf
   ```
4. Скопируйте `infra/` из репозитория `MoonCellar` в `/opt/mooncellar/infra` (чтобы `docker-compose.prod.yml` уже был на месте до запуска скрипта — иначе его принесёт CI на Шаге 3):
   ```bash
   git clone --depth 1 git@github.com:MoonCellar-Team/MoonCellar.git /tmp/mc-repo
   cp -a /tmp/mc-repo/infra/. /opt/mooncellar/infra/
   rm -rf /tmp/mc-repo
   ```

### Шаг 2. Запуск скрипта восстановления
```bash
bash /root/Backups/restore-kit/restore-server.sh
# или если скачали из репо:
bash /opt/mooncellar/infra/scripts/restore-server.sh
```
Скрипт автоматически:
- установит Docker CE, Nginx, Certbot, Cockpit, restic, rclone, nftables;
- отключит сломанный на Debian 13 провайдерский юнит `ssh-keygen.service`;
- восстановит последний снапшот из Google Drive (все конфиги, сертификаты, Grafana, DKIM/mail, Xray, Cockpit, crontab);
- обновит IP-адрес в REALITY-профиле подписки `/var/www/sub/5b927bc26ea66422c9c6458d6797daba` на IP нового сервера;
- поднимет `xray` (**закреплённый digest `26.11.9`**) и `portainer`;
- поднимет стек `mooncellar-infra` (`mongodb`, `rclone-http`, `rclone-s3`, `grafana`, `prometheus`, `loki`, `alloy`, `mail`, `coturn`, `searxng`);
- восстановит базы MongoDB `games` и `game` (`mongorestore --drop`);
- запустит фоновый прогрев кэша Google Drive (`rclone rc vfs/refresh recursive=true _async=true`);
- включит `nginx`, `cockpit.socket` и `cloudflare-origin.service`.

### Шаг 3. Переключение DNS и запуск деплоя приложений
1. **Cloudflare DNS:** обновите `A`-записи на IP нового сервера для всех доменов (`mooncellar.space`, `www`, `api`, `game`, `cdn`, `docs`, `storybook`, `grafana`, `cockpit`, `portainer`, `vpn`, `dev`, `api-dev`, `game-dev`).
2. **GitHub Secrets (`MoonCellar-Team/MoonCellar` → Settings → Secrets → Actions):**
   - Обновите `SSH_HOST` на новый IP.
   - Убедитесь, что публичный ключ от `SSH_PRIVATE_KEY` есть в `/root/.ssh/authorized_keys` (восстанавливается из бэкапа).
3. **Запустите GitHub Actions workflow `CI`** на ветке `main` (и при необходимости на `dev`) — CI соберёт и поднимет все прикладные контейнеры:
   - `mooncellar-frontend`, `mooncellar-backend`, `mooncellar-game`, `mooncellar-docs`, `mooncellar-storybook`
   - `mooncellar-frontend-dev`, `mooncellar-backend-dev`, `mooncellar-game-dev`

---

## 3. Важные грабли из переезда (чтобы не наступить повторно)

### 1. VPN (Xray): не используйте `teddysun/xray:latest`
- На Debian/Docker при установке `:latest` (версия `26.12.31`) профиль **REALITY/Vision** ломается для старых клиентов (например, ядро Xray `25.12.8`): рукопожатие проходит, но трафик висит.
- Всегда используйте закреплённый digest **Xray 26.11.9**:
  ```bash
  teddysun/xray@sha256:b3e117b834878d1e12f91e7b16270db104c2f0e5f0effbc0ece9088c473b5393
  ```
- **XHTTP через Cloudflare** должен идти на **порт 443** (в `/etc/nginx/conf.d/ray.conf`, location `^~ /xhttp-d73989c639be`), а не на 2053 — порт 2053 через Cloudflare из РФ троттлится/блокируется.
- После смены IP сервера обновите IP в REALITY-строке `/var/www/sub/5b927bc26ea66422c9c6458d6797daba` и обновите подписку в VPN-клиенте.

### 2. Почта (`mail` / Resend relay)
- Многие хостеры (включая HostVDS) блокируют исходящий TCP-порт `587`. В `infra/docker-compose.prod.yml` уже прописан `RELAYHOST: smtp.resend.com:2587`.
- Проверьте, что `/opt/mooncellar/mail-dkim` и `/opt/mooncellar/mail-relay` восстановлены с корректными правами.

### 3. `rclone-http` и картинки `/_next/image`
- Полный каталог Google Drive (~4 млн объектов) занимает ~1.84 ГБ в RAM. Лимит контейнера `rclone-http` должен быть **`4g`** (`GOMEMLIMIT: 3500MiB`) и `--dir-cache-time 24h`, иначе Go GC при лимите 2 ГБ сжигает 200%+ CPU.
- После каждого перезапуска `rclone-http` запускайте фоновый прогрев кэша, чтобы первые запросы `/_next/image` не упирались в 7-секундный таймаут Next.js (`504`):
  ```bash
  set -a; source /opt/mooncellar/infra/.env; set +a
  docker exec rclone-http rclone rc \
    --rc-user "$RCLONE_S3_ID" --rc-pass "$RCLONE_S3_KEY" \
    vfs/refresh recursive=true _async=true
  ```
- В `infra/nginx/mooncellar.conf` включена блокировка AI-ботов (`GPTBot`, `ClaudeBot`, `Bytespider` и т.д. → `403`), чтобы они не грузили `/_next/image` и `rclone-http`.

### 4. Cockpit на Debian 13
- По умолчанию Debian запрещает вход `root` в `/etc/cockpit/disallowed-users` — строка `root` должна быть закомментирована.
- Для работы за Nginx + Cloudflare нужен `/etc/cockpit/cockpit.conf`:
  ```ini
  [WebService]
  Origins = https://cockpit.mooncellar.space wss://cockpit.mooncellar.space
  ProtocolHeader = X-Forwarded-Proto
  ```
- Юнит `ssh-keygen.service` от образа провайдера на Debian 13 падает (`unknown key type dsa` в OpenSSH 10) — его нужно отключить (`systemctl disable --now ssh-keygen.service && systemctl reset-failed`).

### 5. Cloudflare Origin Firewall
- Скрипт `/usr/local/sbin/cloudflare-origin-firewall` и юнит `cloudflare-origin.service` ограничивают прямой доступ к порту `443` только диапазонами Cloudflare (порты `22` и `2087` остаются открытыми).

---

## 4. Чеклист проверки после переезда

```bash
# 1. Все контейнеры запущены и здоровы
docker ps --format "table {{.Names}}\t{{.Status}}"

# 2. Нет упавших systemd-сервисов
systemctl --failed

# 3. Сайт, API, CDN, Cockpit отвечают 200
curl -sS -o /dev/null -w "web: %{http_code}\n" https://mooncellar.space/
curl -sS -o /dev/null -w "cockpit: %{http_code}\n" https://cockpit.mooncellar.space/
curl -sS -o /dev/null -w "GPTBot blocked: %{http_code}\n" -A "GPTBot/1.4" https://mooncellar.space/

# 4. Подписка VPN отдаёт новый IP в REALITY и порт 443 в XHTTP
curl -fsS https://vpn.mooncellar.space/sub/5b927bc26ea66422c9c6458d6797daba \
  | base64 -d | sed -E 's#(vless|vmess|trojan)://[^@]+@#\1://<REDACTED>@#g'

# 5. Бэкапы работают
RCLONE_CONFIG=/opt/mooncellar/rclone/rclone.conf \
  RESTIC_REPOSITORY="rclone:gdrive:MoonCellar-Backups/restic" \
  RESTIC_PASSWORD_FILE=/root/.restic-password \
  restic snapshots --compact
```
