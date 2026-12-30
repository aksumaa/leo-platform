#!/bin/sh
set -eu

if [ "$#" -lt 1 ]; then
  echo "Usage: $0 <local-file.dump.enc | r2-object-key> [target-database-url]" >&2
  exit 1
fi

SOURCE="$1"
TARGET_URL="${2:-${TARGET_DATABASE_URL:-${DATABASE_URL:-}}}"
: "${TARGET_URL:?TARGET_DATABASE_URL or DATABASE_URL must be set}"
: "${BACKUP_ENCRYPTION_KEY:?BACKUP_ENCRYPTION_KEY must be set}"

SCRIPT_DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
PG_URL="$(printf '%s' "$TARGET_URL" | sed 's|^postgresql+psycopg://|postgresql://|')"

TMP_ENC=""
ENC_FILE="$SOURCE"
if [ ! -f "$ENC_FILE" ]; then
  : "${R2_BACKUP_BUCKET:?R2_BACKUP_BUCKET must be set when restoring from an R2 key}"
  TMP_ENC="/tmp/leo-restore-$$.dump.enc"
  python3 "$SCRIPT_DIR/r2_sync.py" download "$R2_BACKUP_BUCKET" "$SOURCE" "$TMP_ENC"
  ENC_FILE="$TMP_ENC"
fi

umask 077
TMP_DUMP="/tmp/leo-restore-$$.dump"
cleanup() {
  rm -f "$TMP_DUMP" "$TMP_ENC"
}
trap cleanup EXIT

openssl enc -d -aes-256-cbc -pbkdf2 -iter 100000 -pass env:BACKUP_ENCRYPTION_KEY -in "$ENC_FILE" -out "$TMP_DUMP"

psql "$PG_URL" -v ON_ERROR_STOP=1 -c "CREATE EXTENSION IF NOT EXISTS vector; CREATE EXTENSION IF NOT EXISTS pgcrypto;"
pg_restore --exit-on-error --clean --if-exists --no-owner --no-privileges -d "$PG_URL" "$TMP_DUMP"

echo "Restore completed into target database."
