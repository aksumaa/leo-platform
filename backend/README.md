# LEO backend

FastAPI service for authentication, thoughts, libraries, documents, books, and learning data.

## Setup

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```

Migrations run as a separate step (`python -m app.core.migrate` or `alembic upgrade head`) over `DATABASE_URL_UNPOOLED`, falling back to `DATABASE_URL` outside Vercel. Starting the API does not migrate.

Interactive docs: [http://localhost:8000/docs](http://localhost:8000/docs)

## Main endpoints

- `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/refresh`, `POST /api/auth/logout`, `GET /api/auth/me`
- `POST /api/auth/forgot-password`, `POST /api/auth/reset-password` reset a password by email
- `GET /api/account/security`, `POST /api/account/password/change`, `POST /api/account/password/set`, `POST /api/account/reauth/code`, `POST /api/account/reauth/google`, `GET /api/account/deletion`, `POST /api/account/delete`
- `GET|POST /api/thoughts`, `GET|PUT|DELETE /api/thoughts/{id}`
- `GET|POST /api/libraries`, `GET|PUT|DELETE /api/libraries/{id}`
- `POST /api/materials/move`
- `POST /api/documents`
- `GET|POST /api/books` and chapter routes under `/api/books/{id}/chapters`
- `POST /api/assistant/ask` retrieves the caller's materials and generates only when `AI_API_KEY` is set
- `GET /api/search?q=&mode=hybrid`
- `POST /api/books/{id}/outline` and `GET /api/books/{id}/export?format=pdf|docx`
- `GET /api/graph`
- `GET /api/transcriptions/config` and `POST /api/transcriptions` (multipart `file`, `language`, `consent=true`) transcribe audio with an OpenAI-compatible speech-to-text provider. For `gpt-transcribe` the backend forwards the chosen language as `languages[]`; older models such as `whisper-1` get `language`. If the provider rejects that language, the backend retries once without it
- `POST /api/thoughts/voice` saves a reviewed transcript with optional original audio
- `GET /api/telegram/status`, `POST|DELETE /api/telegram/link` connect a Telegram account
- `POST /api/telegram/webhook` receives Telegram updates when `BOT_TOKEN` and `TELEGRAM_WEBHOOK_SECRET` are set
- `GET /api/admin/status`, `POST /api/admin/login` (email, password, TOTP code), `POST /api/admin/logout`
- `GET /api/admin/overview`, `GET /api/admin/users`, `GET /api/admin/users/{id}`, `GET /api/admin/audit` need an admin session
- `PUT /api/admin/users/{id}/plan`, `PUT /api/admin/users/{id}/block` change a user's plan or access

Default OpenAI models: `AI_MODEL=gpt-6-luna` (sent with `reasoning_effort=none`), `TRANSCRIPTION_MODEL=gpt-transcribe`, `EMBEDDING_MODEL=text-embedding-3-small`.

Plan limits in `app/services/usage.py` cap each user's daily AI use, transcriptions and storage across the website and the Telegram bot. See "Coins and Pro limits" in the root README.

## Tests

```bash
pytest
```

Tests use `TEST_DATABASE_URL`, defaulting to the local `leo_test` database.
