# LEO operations

Production: https://leo-platform-orpin.vercel.app. Vercel hosts the Next.js frontend and the FastAPI backend
(`vercel.json`). Neon holds PostgreSQL, Cloudflare R2 holds files, OpenAI serves AI and transcription.
Setup details are in `README.md`.

## Deploy
1. Work on a branch and open a PR to `main`.
2. Run the checks: `cd backend && pytest`, then in `frontend`: `npx tsc --noEmit`, `npm run lint`,
   `npm run build`, `npx playwright test`.
3. Before a release with a migration, create a Neon backup branch.
4. Tag `main`: `git tag -a pre-<name> origin/main -m "before <name>" && git push origin pre-<name>`.
5. Merge. Vercel builds `main`, runs `python -m app.core.migrate` and registers the Telegram webhook.
6. Check `/api/health`, `/api/health/ready` and sign in.

Preview deployments skip migrations, so a preview that needs a new column fails until it reaches production.

## Rollback
- Fast: Vercel → project → Deployments → pick the last good deployment → **Instant Rollback**.
  Vercel then stops auto-assigning new deployments until you promote one.
- In git: `git revert -m 1 <merge-commit>` and push to `main`.
- Migrations only add columns or tables, so older code keeps working on the newer schema.
  Do not run `alembic downgrade` in production; it drops data.

## Backup and restore
- Neon: create a branch before risky changes (Neon console → Branches → New branch).
  Point-in-time restore is available within the history window of your Neon plan.
- Manual encrypted dump, using the direct (non-pooled) URL and a `pg_dump` at least as new as the server:
  `DATABASE_URL=... BACKUP_ENCRYPTION_KEY=... sh ops/backup/backup.sh`
  Keep the file and the key in separate safe places.
- Restore into an empty database: `BACKUP_ENCRYPTION_KEY=... sh ops/backup/restore.sh <file> <target-url>`.
  `restore.sh` overwrites existing tables in the target, so always pass the target URL.
- Restore drill: `sh ops/backup/restore-drill.sh <source-url> <empty-target-url>`.
  The target name must contain `drill` or `restore`. It compares every table. Run it on a quiet copy,
  because writes during the drill show up as mismatches.
  Last drill: 2026-12-31 on local PostgreSQL 16, 43 tables matched.
- R2 files are not in the database dump. Copy the bucket separately, for example with `rclone sync`.
- On a VPS the `backup` service in `docker-compose.prod.yml` runs daily.

## Monitoring
- `/admin` → **Errors** groups server and browser errors from the last 7 days.
  Only the error type, route and code location are stored (in `admin_audit_log`, actions `error_server`
  and `error_client`), at most 100 per source per hour. Rows older than 30 days are removed when a new error arrives.
- Full tracebacks: Vercel → project → Logs. Search for `leo_error`.
- Uptime: point any free uptime checker at `/api/health/ready`. It returns 503 when the database is down.
  Frequent checks keep the Neon compute awake and use its quota.
- `/api/health` shows which integrations are configured. `"redis": false` is expected on Vercel.

## Environment variables
Names only. Never commit values. Redeploy after a change.

| Group | Names |
| --- | --- |
| Core | `APP_ENV`, `APP_NAME`, `API_PREFIX`, `APP_PUBLIC_URL`, `CORS_ORIGINS` |
| Database | `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `POSTGRES_URL`, `POSTGRES_URL_NON_POOLING`, `POSTGRES_PRISMA_URL`, `TEST_DATABASE_URL`, `REDIS_URL`, `MIGRATE_ON_PREVIEW` |
| Auth | `JWT_SECRET`, `JWT_ALGORITHM`, `ACCESS_TOKEN_MINUTES`, `REFRESH_TOKEN_DAYS` |
| Storage | `STORAGE_BACKEND`, `STORAGE_DIR`, `MAX_UPLOAD_BYTES`, `S3_ENDPOINT_URL`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `S3_BUCKET`, `S3_REGION` |
| Google | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` |
| AI | `AI_PROVIDER`, `AI_API_KEY`, `AI_BASE_URL`, `AI_MODEL`, `EMBEDDING_PROVIDER`, `EMBEDDING_MODEL` |
| Voice | `TRANSCRIPTION_PROVIDER`, `TRANSCRIPTION_API_KEY`, `TRANSCRIPTION_BASE_URL`, `TRANSCRIPTION_MODEL`, `TRANSCRIPTION_TIMEOUT_SECONDS`, `TRANSCRIPTION_MAX_BYTES`, `TRANSCRIPTION_RATE_LIMIT`, `TRANSCRIPTION_RATE_WINDOW_SECONDS` |
| Telegram | `BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`, `TELEGRAM_BOT_USERNAME`, `TELEGRAM_API_URL`, `REGISTER_TELEGRAM_ON_MIGRATE` |
| Email | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_FROM` |
| Admin | `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_TOTP_SECRET` |
| Other | `PDF_FONT_PATH`, `NEXT_PUBLIC_API_URL` (leave unset on Vercel) |
| Backup | `BACKUP_ENCRYPTION_KEY`, `BACKUP_WORK_DIR`, `BACKUP_RETENTION_DAYS`, `BACKUP_CRON`, `TARGET_DATABASE_URL`, `R2_BACKUP_BUCKET`, `R2_BACKUP_PREFIX` |

Avoid rotating `JWT_SECRET`: it signs everyone out and lets deleted accounts claim welcome rewards again.

## Common errors

| Symptom | Cause and fix |
| --- | --- |
| Deploy fails with `Migration setup failed` | Set `DATABASE_URL_UNPOOLED` to the host without `-pooler`. |
| 503 "database is temporarily unavailable" | Check Neon status, quota and `DATABASE_URL`. |
| 500 mentioning a missing column | Migration not applied. Expected on previews; in production read the build log. |
| 429 on sign-in | 10 failed attempts per email or 50 per IP in 15 minutes. Wait or reset the password. |
| 429 on AI or voice | Daily plan limit reached. Resets at 00:00 UTC (05:00 Tashkent). |
| AI or voice stops working | Check the OpenAI balance and whether the model was shut down. |
| Poor Uzbek transcription | `whisper-1` has no `uz` support. Switch to `gpt-transcribe` and retest. |
| Uploads disabled or 413 | Needs `STORAGE_BACKEND=s3` and the S3 values. Vercel caps requests at 4.5 MB. |
| Reset email never arrives | Check SMTP values (Gmail needs an app password) and the Errors tab. |
| Bot is silent | Look for `Telegram setup failed` in the build log and `leo.telegram` in the Errors tab. Check `BOT_TOKEN` and redeploy. |
| `/admin` says the panel is off | Set all three `ADMIN_*` values for Production and redeploy. |
| Admin locked out | Five failures lock sign-in for 15 minutes. Each code works once. |
| Google sign-in fails | `GOOGLE_REDIRECT_URI` must match the URI in Google Cloud Console. |
