#!/bin/sh
set -eu

: "${DATABASE_URL:?DATABASE_URL must be set}"
: "${BACKUP_ENCRYPTION_KEY:?BACKUP_ENCRYPTION_KEY must be set}"

SCRIPT_DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
WORK_DIR="${BACKUP_WORK_DIR:-/tmp/leo-backups}"
PREFIX="${R2_BACKUP_PREFIX:-pg-backups}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-30}"

mkdir -p "$WORK_DIR"
OUT_FILE="$WORK_DIR/leo-${STAMP}.dump.enc"

# Strip SQLAlchemy driver suffix if present (e.g. postgresql+psycopg:// -> postgresql://).
PG_URL="$(printf '%s' "$DATABASE_URL" | sed 's|^postgresql+psycopg://|postgresql://|')"

# Dump to a file first: in a pipe, a failed pg_dump would still leave an encrypted file behind.
umask 077
TMP_DUMP="$WORK_DIR/leo-${STAMP}-$$.dump"
trap 'rm -f "$TMP_DUMP"' EXIT
pg_dump "$PG_URL" --format=custom --compress=6 --no-owner --no-privileges --file="$TMP_DUMP"
openssl enc -aes-256-cbc -pbkdf2 -iter 100000 -salt -pass env:BACKUP_ENCRYPTION_KEY -in "$TMP_DUMP" -out "$OUT_FILE"
rm -f "$TMP_DUMP"

if [ ! -s "$OUT_FILE" ]; then
  echo "Backup failed: output file is empty" >&2
  rm -f "$OUT_FILE"
  exit 1
fi

echo "Created encrypted backup: $OUT_FILE ($(wc -c < "$OUT_FILE") bytes)"

if [ -n "${R2_BACKUP_BUCKET:-}" ]; then
  python3 "$SCRIPT_DIR/r2_sync.py" upload "$OUT_FILE" "$R2_BACKUP_BUCKET" "${PREFIX}/leo-${STAMP}.dump.enc"
  python3 "$SCRIPT_DIR/r2_sync.py" prune "$R2_BACKUP_BUCKET" "${PREFIX}/" --keep-days "$RETENTION_DAYS"
  rm -f "$OUT_FILE"
fi
