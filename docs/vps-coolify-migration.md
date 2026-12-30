# Moving LEO from Vercel + Neon to an Ubuntu VPS (Coolify + Docker Compose)

Target host: **1× Ubuntu 24.04 LTS VPS (2 vCPU, 4 GB RAM)** managed with **Coolify**, running `docker-compose.prod.yml`.

> [!IMPORTANT]
> Do not switch DNS or shut down Vercel/Neon until every verification step below passes on the VPS.

---

## 1. Architecture on the VPS

- **Coolify Traefik** terminates **HTTPS** (Let's Encrypt) for your domain on ports `80`/`443` and forwards traffic to `proxy:80`.
- **`proxy` (Caddy)** routes `/api` and `/api/*` to `backend:8000`, and all other paths (`/*`) to `frontend:3000`.
- **`migrate`** runs `python -m app.core.migrate` on every deploy before `backend` starts, and registers the Telegram webhook when `REGISTER_TELEGRAM_ON_MIGRATE=true` and `APP_ENV=production`.
- **`postgres` (`pgvector/pgvector:pg16`)** and **`redis` (`redis:7-alpine`)** are attached only to the `internal` Docker bridge network with **no host `ports:` published**.
- **User files** (`documents`, `voice` recordings) go directly to **Cloudflare R2** (`STORAGE_BACKEND=s3`), not the VPS disk.
- **`backup`** runs `ops/backup/backup.sh` daily at `03:00 UTC`, creating an AES-256-CBC encrypted `pg_dump` (`*.dump.enc`) and uploading it to a dedicated R2 backup bucket (`R2_BACKUP_BUCKET`), pruning backups older than `BACKUP_RETENTION_DAYS` (default `30`).

---

## 2. Complete Environment Variable Reference

Set these in **Coolify → Project → Environment Variables** (never commit real secrets).

### Core & Database
| Variable | Required | Value / Notes |
| --- | --- | --- |
| `APP_NAME` | No | `LEO` |
| `APP_ENV` | Yes | `production` |
| `APP_PUBLIC_URL` | Yes | `https://your-domain.com` (no trailing slash) |
| `CORS_ORIGINS` | Yes | `https://your-domain.com` (comma-separated if multiple) |
| `POSTGRES_USER` | No | `leo` |
| `POSTGRES_PASSWORD` | Yes | Strong random password (`openssl rand -hex 24`) |
| `POSTGRES_DB` | No | `leo` |
| `JWT_SECRET` | Yes | Unique random secret (`openssl rand -hex 32`) |
| `JWT_ALGORITHM` | No | `HS256` |
| `ACCESS_TOKEN_MINUTES` | No | `30` |
| `REFRESH_TOKEN_DAYS` | No | `14` |

### Cloudflare R2 (User Files + Encrypted Backups)
| Variable | Required | Value / Notes |
| --- | --- | --- |
| `STORAGE_BACKEND` | Yes | `s3` |
| `MAX_UPLOAD_BYTES` | No | `26214400` (25 MB; no longer capped at Vercel's 4.5 MB limit) |
| `S3_ENDPOINT_URL` | Yes | `https://<ACCOUNT_ID>.r2.cloudflarestorage.com` |
| `S3_ACCESS_KEY` | Yes | R2 API token Access Key ID |
| `S3_SECRET_KEY` | Yes | R2 API token Secret Access Key |
| `S3_BUCKET` | Yes | Existing R2 bucket name for user uploads |
| `S3_REGION` | No | `auto` |
| `R2_BACKUP_BUCKET` | Yes | Private R2 bucket for DB backups (e.g. `leo-backups`) |
| `R2_BACKUP_PREFIX` | No | `pg-backups` |
| `BACKUP_ENCRYPTION_KEY` | Yes | Strong passphrase (`openssl rand -base64 32`) — **store in your password manager!** |
| `BACKUP_CRON` | No | `0 3 * * *` (daily 03:00 UTC) |
| `BACKUP_RETENTION_DAYS` | No | `30` |

### Google OAuth
| Variable | Required | Value / Notes |
| --- | --- | --- |
| `GOOGLE_CLIENT_ID` | Yes (for Google login) | From Google Cloud Console |
| `GOOGLE_CLIENT_SECRET` | Yes (for Google login) | From Google Cloud Console |
| `GOOGLE_REDIRECT_URI` | Yes (for Google login) | `https://your-domain.com/api/auth/google/callback` |

### AI & Transcription
| Variable | Required | Value / Notes |
| --- | --- | --- |
| `AI_PROVIDER` | No | `openai-compatible` (or `anthropic`, `groq`, `xai`) |
| `AI_API_KEY` | Yes (for AI) | Provider API key |
| `AI_BASE_URL` | No | `https://api.openai.com/v1` |
| `AI_MODEL` | No | `gpt-6-luna` (replaces `gpt-4.1` and `gpt-4o-mini`, shut down 2027-01-14) |
| `EMBEDDING_PROVIDER` | No | `auto` |
| `EMBEDDING_MODEL` | No | `text-embedding-3-small` |
| `TRANSCRIPTION_PROVIDER` | No | `openai-compatible` |
| `TRANSCRIPTION_API_KEY` | No | Separate key if different from `AI_API_KEY` |
| `TRANSCRIPTION_BASE_URL` | No | Optional override |
| `TRANSCRIPTION_MODEL` | No | `gpt-transcribe` (replaces `whisper-1`, shut down 2027-02-26) |
| `TRANSCRIPTION_TIMEOUT_SECONDS` | No | `90` |
| `TRANSCRIPTION_MAX_BYTES` | No | `26214400` |
| `TRANSCRIPTION_RATE_LIMIT` | No | `20` |
| `TRANSCRIPTION_RATE_WINDOW_SECONDS` | No | `3600` |

### Telegram Bot
| Variable | Required | Value / Notes |
| --- | --- | --- |
| `BOT_TOKEN` | Yes (for bot) | BotFather token for `@leo_personall_bot` |
| `TELEGRAM_WEBHOOK_SECRET` | Yes (for bot) | Random secret (`[A-Za-z0-9_-]{1,256}`) |
| `TELEGRAM_BOT_USERNAME` | No | `leo_personall_bot` |
| `REGISTER_TELEGRAM_ON_MIGRATE` | No | `true` |

### Admin panel (Optional)
| Variable | Required | Value / Notes |
| --- | --- | --- |
| `ADMIN_EMAIL` | Yes (for admin) | Sign-in email for the single admin |
| `ADMIN_PASSWORD` | Yes (for admin) | Unique password, at least 16 characters |
| `ADMIN_TOTP_SECRET` | Yes (for admin) | Base32 TOTP secret; setup steps in `README.md` |

With Google OAuth configured, the Google account whose verified email equals `ADMIN_EMAIL` can also sign in. It reuses `GOOGLE_REDIRECT_URI`, and its session lasts 7 days. Serve the site and the API on the same site so the browser sends the session cookie.

### SMTP (Optional, for password reset)
| Variable | Required | Value / Notes |
| --- | --- | --- |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_FROM` | No | Leave empty if not configured yet |

---

## 3. Step-by-Step VPS & Coolify Setup

### Step 1: Prepare the Ubuntu VPS
```bash
# SSH into the VPS as root or sudo user
sudo apt-get update && sudo apt-get upgrade -y

# Add 2 GB swap (recommended on a 4 GB RAM host during Next.js Docker builds)
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab

# Firewall: allow only SSH, HTTP, HTTPS (Postgres & Redis stay closed)
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow 22/tcp
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw --force enable
```

### Step 2: Install Coolify
```bash
curl -fsSL https://cdn.coollabs.io/coolify/install.sh | sudo bash
```
Open Coolify's UI (`http://<VPS_IP>:8000`), create the admin account, and add **localhost** as the server.

### Step 3: Create the Resource in Coolify
1. **New Resource → Docker Compose** → connect `aksumaa/leo-platform` (branch `main` after PR is merged).
2. Set **Docker Compose Location** to `docker-compose.prod.yml`.
3. Under **Services → `proxy`**, set the domain to `https://your-domain.com:80` (or `https://staging.your-domain.com:80` first before DNS cutover). Coolify's Traefik automatically provisions Let's Encrypt TLS.
4. Paste all environment variables from Section 2.
5. Click **Deploy** and verify:
   - `migrate` exits `0`
   - `postgres`, `redis`, `backend`, `frontend`, `proxy`, `backup` are all `healthy` / `running`
   - `curl -sS https://your-domain.com/api/health` returns `{"status":"ok", ...}`

---

## 4. Data Migration Plan (Neon + R2 → VPS + R2)

### Files (Cloudflare R2)
- **No file migration is needed** if you point `S3_ENDPOINT_URL`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, and `S3_BUCKET` to your existing Cloudflare R2 bucket. All existing `file_url` / storage keys in PostgreSQL continue to resolve immediately.
- *(Optional)* Create a **separate** private R2 bucket (`leo-backups`) for `R2_BACKUP_BUCKET` so database backups are isolated from user uploads.

### PostgreSQL (Neon → VPS)
1. **Put Vercel in maintenance / read-only** (or schedule a brief 5-minute window) so no new writes happen during dump/restore.
2. **Dump from Neon** using the **direct (unpooled)** Neon URL (`DATABASE_URL_UNPOOLED` from Vercel):
   ```bash
   pg_dump "$NEON_DATABASE_URL_UNPOOLED" \
     --format=custom \
     --no-owner \
     --no-privileges \
     -f leo-neon-migration.dump
   ```
3. **Copy dump to VPS** (`scp leo-neon-migration.dump root@<VPS_IP>:/tmp/`).
4. **Restore into the VPS `postgres` container**:
   ```bash
   # Find the compose project's postgres container
   PG_CONTAINER=$(docker ps --filter "name=postgres" --format "{{.Names}}" | head -n1)

   docker exec -i "$PG_CONTAINER" psql -U leo -d leo \
     -c "CREATE EXTENSION IF NOT EXISTS vector; CREATE EXTENSION IF NOT EXISTS pgcrypto;"

   docker exec -i "$PG_CONTAINER" pg_restore \
     --clean --if-exists --no-owner --no-privileges \
     -U leo -d leo < /tmp/leo-neon-migration.dump

   rm -f /tmp/leo-neon-migration.dump
   ```
5. **Verify row counts** match Neon:
   ```bash
   docker exec -it "$PG_CONTAINER" psql -U leo -d leo -c "
     SELECT 'users' AS tbl, count(*) FROM users
     UNION ALL SELECT 'libraries', count(*) FROM libraries
     UNION ALL SELECT 'thoughts', count(*) FROM thoughts
     UNION ALL SELECT 'documents', count(*) FROM documents
     UNION ALL SELECT 'books', count(*) FROM books;
   "
   ```
6. Re-run `migrate` (or redeploy in Coolify) to ensure `alembic_version` is at `head`.

---

## 5. Encrypted Backup & Restore Verification

- **Run a manual backup right away**:
  ```bash
  BACKUP_CONTAINER=$(docker ps --filter "name=backup" --format "{{.Names}}" | head -n1)
  docker exec "$BACKUP_CONTAINER" /ops/backup.sh
  ```
- **List backups in R2**:
  ```bash
  docker exec "$BACKUP_CONTAINER" python3 /ops/r2_sync.py list "$R2_BACKUP_BUCKET" pg-backups/
  ```
- **Test restore into a temporary database**:
  ```bash
  docker exec "$PG_CONTAINER" createdb -U leo leo_restore_check
  docker exec "$BACKUP_CONTAINER" /ops/restore.sh \
    "pg-backups/leo-<TIMESTAMP>.dump.enc" \
    "postgresql://leo:${POSTGRES_PASSWORD}@postgres:5432/leo_restore_check"
  docker exec "$PG_CONTAINER" dropdb -U leo leo_restore_check
  ```

---

## 6. External Integration Updates (Google OAuth & Telegram)

### Google OAuth
1. In **Google Cloud Console → APIs & Services → Credentials → OAuth 2.0 Client**:
   - Add **Authorized JavaScript origin**: `https://your-domain.com`
   - Add **Authorized redirect URI**: `https://your-domain.com/api/auth/google/callback`
   - *(Keep the old `leo-platform-orpin.vercel.app` URI until cutover is complete, then remove it.)*
2. Set `GOOGLE_REDIRECT_URI=https://your-domain.com/api/auth/google/callback` in Coolify.

### Telegram Bot (`@leo_personall_bot`)
- When `APP_PUBLIC_URL=https://your-domain.com` and `REGISTER_TELEGRAM_ON_MIGRATE=true`, the `migrate` service automatically calls `setWebhook` to `https://your-domain.com/api/telegram/webhook` on deploy.
- **Note**: Telegram only allows **one** webhook URL per bot token. Do not set `REGISTER_TELEGRAM_ON_MIGRATE=true` on a staging deploy with the production `BOT_TOKEN` or it will steal webhook traffic from Vercel before DNS cutover.
- Verify after cutover:
  ```bash
  curl -sS "https://api.telegram.org/bot${BOT_TOKEN}/getWebhookInfo"
  ```
  Confirm `"url": "https://your-domain.com/api/telegram/webhook"` and `pending_update_count: 0`.

---

## 7. DNS Cutover & Rollback

1. **24h before cutover**: Lower DNS TTL on your domain's `A` / `AAAA` record to `60` seconds.
2. **Cutover**: Point `A` record to `<VPS_IP>`, wait for propagation, and verify HTTPS + `/api/health` + login + Google OAuth + Telegram bot + file upload/download.
3. **Rollback**: Keep Vercel + Neon untouched for 48 hours. If anything fails, point the `A`/CNAME record back to Vercel and re-register the Telegram webhook on `https://leo-platform-orpin.vercel.app/api/telegram/webhook`.
