#!/bin/sh
set -eu

CONTAINER="${MONGO_CONTAINER:-mongodb}"
SRC="${SRC:-games}"
DST="${DST:-games_dev}"
ARCHIVE="/tmp/mooncellar-db-copy.gz"
FORCE=0

for arg in "$@"; do
  case "$arg" in
    --force) FORCE=1 ;;
    *) echo "usage: $0 [--force]" >&2; exit 2 ;;
  esac
done

if ! docker inspect "$CONTAINER" >/dev/null 2>&1; then
  echo "::error::container $CONTAINER is not running" >&2
  exit 1
fi

mongo() {
  docker exec -i "$CONTAINER" sh -c \
    'mongosh --quiet -u "$MONGO_INITDB_ROOT_USERNAME" -p "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin --file /dev/stdin'
}

collections() {
  printf 'print(db.getSiblingDB("%s").getCollectionNames().length)\n' "$1" | mongo
}

documents() {
  printf 'print(Number(db.getSiblingDB("%s").stats().objects))\n' "$1" | mongo
}

size_mb() {
  printf 'print(Math.round(db.getSiblingDB("%s").stats().storageSize / 1048576))\n' "$1" | mongo
}

if [ -f "$ARCHIVE" ] || docker exec "$CONTAINER" test -f "$ARCHIVE" 2>/dev/null; then
  docker exec "$CONTAINER" rm -f "$ARCHIVE"
fi

if [ "$FORCE" -eq 0 ]; then
  EXISTING=$(collections "$DST")
  EXISTING_DOCS=$(documents "$DST")
  if [ "${EXISTING:-0}" -gt 0 ] 2>/dev/null && [ "${EXISTING_DOCS:-0}" -gt 0 ] 2>/dev/null; then
    echo "$DST already holds $EXISTING collections ($EXISTING_DOCS documents); nothing copied."
    echo "run with --force to replace it."
    exit 0
  fi
fi

echo "dumping $SRC from $CONTAINER"
docker exec "$CONTAINER" sh -c "mongodump --gzip --archive=$ARCHIVE --db $SRC \
  -u \"\$MONGO_INITDB_ROOT_USERNAME\" -p \"\$MONGO_INITDB_ROOT_PASSWORD\" --authenticationDatabase admin"

if ! docker exec "$CONTAINER" test -s "$ARCHIVE"; then
  echo "::error::the dump is empty, $SRC was not touched" >&2
  exit 1
fi

echo "archive: $(docker exec "$CONTAINER" du -h "$ARCHIVE" | cut -f1)"
df -h / | tail -1

echo "dropping $DST"
printf 'db.getSiblingDB("%s").dropDatabase()\n' "$DST" | mongo >/dev/null

echo "restoring into $DST"
docker exec "$CONTAINER" sh -c "cat $ARCHIVE | mongorestore --gzip --archive \
  --nsFrom '$SRC.*' --nsTo '$DST.*' \
  -u \"\$MONGO_INITDB_ROOT_USERNAME\" -p \"\$MONGO_INITDB_ROOT_PASSWORD\" --authenticationDatabase admin" \
  2>&1 | tail -3

docker exec "$CONTAINER" rm -f "$ARCHIVE"

if docker inspect mooncellar-backend-dev >/dev/null 2>&1; then
  echo "rekeying two-factor secrets from the production key to the dev key"
  docker cp "$(dirname "$0")/dev-2fa-rekey.mjs" \
    mooncellar-backend-dev:/tmp/dev-2fa-rekey.mjs
  docker exec \
    -e SRC_JWT_SECRET="$(docker exec mooncellar-backend sh -c 'grep -m1 ^JWT_SECRET= /app/apps/api/.env | cut -d= -f2-')" \
    -e DST_JWT_SECRET="$(docker exec mooncellar-backend-dev sh -c 'grep -m1 ^JWT_SECRET= /app/apps/api/.env | cut -d= -f2-')" \
    -e MONGO_DB_NAME="$DST" \
    -w /app/apps/api mooncellar-backend-dev \
    bun --env-file=/app/apps/api/.env /tmp/dev-2fa-rekey.mjs
else
  echo "mooncellar-backend-dev is not running; two-factor secrets keep the production key"
fi

echo "$SRC: $(collections "$SRC") collections, $(documents "$SRC") documents"
echo "$DST: $(collections "$DST") collections, $(documents "$DST") documents, $(size_mb "$DST") MB"
df -h / | tail -1
