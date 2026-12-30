#!/bin/sh
# Backs up one database, restores it into a separate empty one and compares every table.
# Usage: restore-drill.sh <source-url> <empty-target-url>
# The target database name must contain "drill" or "restore".
set -eu

if [ "$#" -ne 2 ]; then
  echo "Usage: $0 <source-url> <empty-target-url>" >&2
  exit 1
fi
SOURCE="$(printf '%s' "$1" | sed 's|^postgresql+psycopg://|postgresql://|')"
TARGET="$(printf '%s' "$2" | sed 's|^postgresql+psycopg://|postgresql://|')"
SCRIPT_DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"

q() { psql "$1" -X -q -At -v ON_ERROR_STOP=1 -c "$2"; }
TABLES="SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename"

TARGET_DB="$(q "$TARGET" 'SELECT current_database()')"
case "$TARGET_DB" in
  *drill*|*restore*) ;;
  *) echo "Refusing: target database name must contain 'drill' or 'restore'" >&2; exit 1 ;;
esac
if [ -n "$(q "$TARGET" "$TABLES")" ]; then
  echo "Refusing: target database is not empty" >&2
  exit 1
fi
SOURCE_TABLES="$(q "$SOURCE" "$TABLES")"
if [ -z "$SOURCE_TABLES" ]; then
  echo "Source database has no tables" >&2
  exit 1
fi

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
BACKUP_ENCRYPTION_KEY="$(openssl rand -hex 24)"
export BACKUP_ENCRYPTION_KEY

DATABASE_URL="$SOURCE" BACKUP_WORK_DIR="$WORK" R2_BACKUP_BUCKET="" sh "$SCRIPT_DIR/backup.sh" >/dev/null
sh "$SCRIPT_DIR/restore.sh" "$WORK"/*.dump.enc "$TARGET" >/dev/null

if [ "$SOURCE_TABLES" != "$(q "$TARGET" "$TABLES")" ]; then
  echo "Table lists differ" >&2
  exit 1
fi

fingerprint() {
  q "$1" "SET TimeZone = 'UTC'; SELECT count(*) || ' ' || coalesce(md5(string_agg(h, '' ORDER BY h)), '-') FROM (SELECT md5(t::text) AS h FROM public.\"$2\" t) s"
}

total=0
count=0
failed=0
for table in $SOURCE_TABLES; do
  before="$(fingerprint "$SOURCE" "$table")"
  after="$(fingerprint "$TARGET" "$table")"
  if [ "$before" != "$after" ]; then
    echo "MISMATCH $table: ${before%% *} rows before, ${after%% *} after" >&2
    failed=1
  fi
  total=$((total + ${after%% *}))
  count=$((count + 1))
done
[ "$failed" -eq 0 ] || exit 1
echo "Restore drill passed: $count tables, $total rows match. Schema version: $(q "$TARGET" 'SELECT version_num FROM alembic_version')"
