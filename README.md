# LEO

Private-first personal knowledge, learning, and creation platform.

## Current status

The Next.js app in `frontend/` is connected to the FastAPI backend in `backend/`. Accounts, thoughts, libraries, collections, documents, books, vocabulary, and learning items persist in PostgreSQL.

The assistant retrieves a user's saved materials and shows those sources. Generated answers, provider embeddings, and cloud speech-to-text run only when the matching API keys are set. Without those keys, LEO returns retrieved notes and does not invent a reply. Browser speech recognition can fill a transcript when the browser supports it. Google OAuth and Telegram are prepared but not live. Password reset by email works when SMTP is configured.

## Local run without Docker

PostgreSQL 16 with pgvector, and Redis, must be running.

```bash
# Database
export LC_ALL=en_US.UTF-8
/opt/homebrew/opt/postgresql@16/bin/pg_ctl -D /opt/homebrew/var/postgresql@16 -l /opt/homebrew/var/log/postgresql@16.log start
createdb leo
psql -d leo -c "CREATE EXTENSION IF NOT EXISTS vector; CREATE EXTENSION IF NOT EXISTS pgcrypto;"

# Redis
redis-cli ping

# Backend
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
# Set DATABASE_URL to your local Postgres user and database.
alembic upgrade head
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000

# Frontend, in another terminal
cd frontend
npm install
cp .env.example .env.local
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). API docs: [http://localhost:8000/docs](http://localhost:8000/docs).

## Docker Compose

Docker is the portable path when it is installed:

```bash
cp backend/.env.example backend/.env
docker compose up --build
```

Compose starts PostgreSQL with pgvector, Redis, MinIO, and the API. A one-shot `migrate` service applies migrations before the API starts.

## Vercel

The repository deploys as one Vercel Services project. `vercel.json` builds `frontend/` as Next.js and `backend/` as FastAPI, then rewrites `/api/*` to the backend and every other path to the frontend.

Set these project environment variables before the first production deploy:

- `DATABASE_URL`: PostgreSQL with the `vector` and `pgcrypto` extensions enabled. On Neon, use the pooled (`-pooler`) connection string here.
- `DATABASE_URL_UNPOOLED`: the direct (non-pooled) connection string for the same database. On Neon, this is the host without `-pooler`. `POSTGRES_URL_NON_POOLING` is accepted as an alias. When unset, migrations derive the direct Neon URL from `DATABASE_URL`, or use `DATABASE_URL` itself when it is already direct.
- `JWT_SECRET`: a unique secret
- `APP_ENV=production`
- `STORAGE_BACKEND=s3` plus `S3_ENDPOINT_URL`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `S3_BUCKET`, and `S3_REGION` for durable uploads

Leave `NEXT_PUBLIC_API_URL` unset on Vercel. The production frontend calls same-origin `/api` routes. Redis is optional. AI, speech, SMTP, and Google OAuth stay optional and use the same backend variable names as `backend/.env.example`.

OpenAI defaults are `AI_MODEL=gpt-6-luna`, `TRANSCRIPTION_MODEL=gpt-transcribe`, and `EMBEDDING_MODEL=text-embedding-3-small`. Explicit environment values override these defaults. OpenAI shuts down `gpt-4.1` and `gpt-4o-mini` on 2027-01-14 and `whisper-1` on 2027-02-26, so replace those values in `AI_MODEL` and `TRANSCRIPTION_MODEL` and redeploy. Deploy this code before setting `TRANSCRIPTION_MODEL=gpt-transcribe`, because that model needs the `languages` field.

On Vercel, the backend service runs `python -m app.core.migrate` during the deployment build step (see `vercel.json`). API instances do not migrate on startup. Migrations use a direct connection and hold a transaction-scoped lock. A missing or pooled migration URL, or a failed migration, fails the deployment. The database URL and `JWT_SECRET` must be available to the build.

Preview deployments skip migrations so they cannot change a shared production database. To migrate a separate preview database, set `MIGRATE_ON_PREVIEW=true` and a preview `DATABASE_URL_UNPOOLED`.

Local file storage is ephemeral there, and request bodies are limited to 4.5 MB.

## Password reset and account security

Set `SMTP_HOST`, `SMTP_PORT` (587, STARTTLS), `SMTP_USERNAME`, `SMTP_PASSWORD` and `SMTP_FROM`, then redeploy. For Gmail use `smtp.gmail.com`, port 587, the Gmail address as username and sender, and a Google app password. Port 465 uses implicit TLS. Reset links point at `APP_PUBLIC_URL`, which defaults to the production domain on Vercel. Without SMTP, `/api/auth/forgot-password` returns 503.

- Reset links are single use, stored hashed in `password_reset_tokens`, and expire after 30 minutes. A reset ends every session.
- Limits: 3 reset requests per email and 10 per IP each hour, and 300 reset emails per day. Attempts are counted in the `rate_limit_events` table under keyed hashes.
- Settings lets users change their password, which signs out other devices. Accounts without a password confirm with Google or a one-time code first.
- Deleting an account needs the same confirmation, warns about shared libraries, and removes stored files. Telegram-only accounts confirm with a code from the bot.
- Deletion also clears the account's rate-limit entries, Telegram chat state, pending bot invites, its id in an inviter's ledger key, and references to its content in other users' recent views and AI sources. Only the keyed hashes in `reward_claims` remain.

## Telegram bot

Set `BOT_TOKEN` and `TELEGRAM_WEBHOOK_SECRET` (letters, digits, `_`, `-`) for production. The production deploy step registers `/api/telegram/webhook` on `APP_PUBLIC_URL` and the bot commands. Users connect from Settings with a single-use link that expires after 10 minutes. Without these variables the site works normally and the webhook returns 503.

After saving a note, the bot offers up to five recent shelves, a new shelf, and an Open button. A note stays in Inbox until the user picks a shelf. Moving can be undone, and "Always save here" sets a default shelf that `/settings` can clear.

Inside the Telegram Mini App, linked users sign in through `POST /api/auth/telegram`. New users can create an account without an email (`POST /api/telegram/webapp/register`) or sign in to an existing account and link it (`POST /api/telegram/webapp/link`). Accounts without an email add one in Settings (`POST /api/auth/credentials`) before they can disconnect Telegram. The Mini App refreshes notes when it regains focus.

## Shared libraries

Libraries are private by default. Owners can share a library with invited viewers or editors, or make it public so signed-in users can find it on Explore. Every content endpoint checks access through `can_access` in `backend/app/services/permissions.py`. Search and the assistant include the user's own content and libraries they have joined. Reports on public libraries are stored in the `library_reports` table.

## Admin panel

The admin panel lives at `/admin` and stays off until it is configured. The single admin account is separate from normal LEO accounts and signs in with a password and a 6-digit authenticator code.

1. Deploy this code to production. The production deploy applies the migration.
2. Open `/admin` and click **Generate a 2FA secret**. The secret is created in your browser and is not sent to the server. You can also run `python3 -c "import base64,os;print(base64.b32encode(os.urandom(20)).decode())"`.
3. Add the secret to an authenticator app (Google Authenticator, 1Password, Authy) as a time-based setup key.
4. In Vercel, open the project, then **Settings → Environment Variables**, and add these for Production only:
   - `ADMIN_EMAIL`: the email you will sign in with
   - `ADMIN_PASSWORD`: a unique password of at least 16 characters
   - `ADMIN_TOTP_SECRET`: the secret from step 2
5. Redeploy production, open `/admin`, and sign in.

When Google OAuth is configured, `/admin` also offers **Sign in with Google**. It reuses `GOOGLE_REDIRECT_URI` and needs no extra settings. Only a Google account whose verified email equals `ADMIN_EMAIL` gets in; everyone else sees the same "No access" message. This flow never creates a LEO user or a user session, and a user session never opens `/admin`. The session lasts 7 days in a Secure, HttpOnly cookie, is revoked on sign-out, and requires the `X-LEO-Admin` header against cross-site requests. Google sign-in skips the authenticator code, so turn on 2-step verification for that Google account. Password and code remain as a fallback.

Password sessions last 60 minutes. Five failed password sign-ins lock password sign-in for 15 minutes. Changing any of the three values and redeploying ends existing sessions; remove them to turn the panel off.

The panel shows account details and counts only. It never returns passwords or note content. Pro granted by an admin has no end date and applies the Pro limits. Removing Pro also ends any trial or coin-bought days. The Coins tab and each user's page show balances, the coin ledger and referrals; a manual adjustment needs a reason, which the user can see. Blocking a user signs them out and stops their access to the site and the Telegram bot; their data is kept. Plan changes, coin adjustments, blocks, and admin sign-ins go to the admin log.

Voice minutes, AI cost, and feature activity are recorded from this release onward. AI cost is an estimate from the list prices in `backend/app/services/metering.py`; calls to models without a listed price are counted separately. When the provider reports no audio length, the length is estimated.

## Coins and Pro limits

| Plan | AI requests per day | Transcriptions per day | Storage |
| --- | --- | --- | --- |
| Free | 3 | 3 | 100 MB |
| Pro | 20 | 30 | 2 GB |

- Limits are enforced on the server across the website, the Mini App and the Telegram bot. AI requests cover the assistant and the book studio. Days and months follow UTC. There are no card payments.
- Every new person gets a 30-day Pro trial. Accounts that existed before this release get 30 days from the migration. When Pro ends, no data is deleted; uploads pause while storage is over the limit.
- Signup gives 5 coins once per person. An inviter gets 10 coins after an invited friend is active on 3 different days. Invite links are `/?ref=CODE` and `t.me/<bot>?start=ref_CODE`.
- 50 coins buy 7 days of Pro, at most twice per calendar month. Every change is kept in the `coin_ledger` table.
- An email (ignoring `+tags` and Gmail dots), Google account or Telegram account seen before gets neither the trial nor the signup coins again, even after the first account was deleted. Identities added later are recorded when they are added. A web invite applies only to an account created in the last 24 hours.
- After deletion only an HMAC-SHA256 of each identity remains, in `reward_claims`. Its key is derived from `JWT_SECRET`, so migrations need the same `JWT_SECRET` as the API. Rotating `JWT_SECRET` makes earlier records unmatchable: identities of deleted or unlinked accounts can then earn the trial and coins once more. Live accounts keep their trial and are recorded again at their next sign-in or token refresh.
- Users see this at `/coins` and with the bot commands `/coins` and `/invite`. Rules live in `backend/app/services/coins.py` and `backend/app/services/usage.py`.

## Tests

```bash
cd backend
source .venv/bin/activate
pytest
```

## Architecture notes

- Product requirements remain in `docs/`.
- The API is served at `/api` and also aliased at `/api/v1`.
- Files are stored locally by default, or in S3-compatible storage when `STORAGE_BACKEND=s3`.
- Secrets stay in backend environment variables. The frontend only receives `NEXT_PUBLIC_API_URL`.
