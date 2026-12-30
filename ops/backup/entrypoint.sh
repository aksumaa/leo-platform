#!/bin/sh
set -eu

CRON_SCHEDULE="${BACKUP_CRON:-0 3 * * *}"
echo "${CRON_SCHEDULE} /ops/backup.sh >> /proc/1/fd/1 2>> /proc/1/fd/2" > /etc/crontabs/root
echo "Scheduled daily encrypted PostgreSQL backup: ${CRON_SCHEDULE} UTC"
exec crond -f -l 2
