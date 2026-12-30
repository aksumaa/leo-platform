FROM postgres:16-alpine

RUN apk add --no-cache openssl python3 py3-boto3 tzdata

WORKDIR /ops
COPY r2_sync.py backup.sh restore.sh entrypoint.sh /ops/
RUN chmod +x /ops/backup.sh /ops/restore.sh /ops/entrypoint.sh

ENTRYPOINT ["/ops/entrypoint.sh"]
