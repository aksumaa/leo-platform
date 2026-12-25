# LEO

Private-first personal knowledge, learning, and creation platform.

## Current status

The Next.js app in `frontend/` is connected to the FastAPI backend in `backend/`. Accounts, thoughts, libraries, collections, documents, books, vocabulary, and learning items persist in PostgreSQL.

The assistant retrieves a user's saved materials and shows those sources. Generated answers, provider embeddings, and cloud speech-to-text run only when the matching API keys are set. Without those keys, LEO returns retrieved notes and does not invent a reply. Browser speech recognition can fill a transcript when the browser supports it. Google OAuth and Telegram are prepared but not live. Password reset works in development without SMTP; production email needs SMTP settings.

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

Compose starts PostgreSQL with pgvector, Redis, MinIO, and the API.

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
