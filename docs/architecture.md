# Architecture

Working name: **LEO**. Status: Task 0 proposal, awaiting approval.

## 1. Product interpretation

The product is a private-first personal knowledge system with five jobs:

1. **Capture** — save text, voice, photos, and documents from Web and Telegram.
2. **Organize** — libraries, chapters, tags, versions, and files.
3. **Learn** — learning spaces, vocabulary, spaced repetition, speaking, writing.
4. **Remember** — search, RAG, reflection, time machine, reminders.
5. **Create** — turn selected personal materials into books.

The durable advantage is a personal knowledge base that keeps originals, sources, and structure. AI is an assistant on top of that base.

Principles that constrain architecture:

- Private by default.
- User owns data.
- AI suggests; the user confirms mutations.
- Web and Telegram share one backend and one PostgreSQL database.
- Everything is searchable.
- Originals survive AI processing.
- Daily capture must stay faster than opening a text editor.

## 2. Current workspace

`/Users/shoabbosovamuslima/Downloads/LEO` is empty. There is no existing application code to preserve.

The parent Git repository is the user home directory. Task 1 must initialize a **dedicated repository inside LEO**. Application code must not be committed to the home repository.

## 3. System context

```text
                 USER
                   |
        +----------+----------+
        |                     |
     WEB APP             TELEGRAM BOT
     Next.js               aiogram 3
        |                     |
        +----------+----------+
                   |
              FASTAPI  /api/v1
                   |
     +-------------+--------------+
     |             |              |
  AUTH/USERS    CORE API      AI GATEWAY
     |             |              |
     +-------------+--------------+
                   |
            POSTGRESQL + pgvector
                   |
       +-----------+-----------+
       |           |           |
     REDIS     S3 STORAGE   PROVIDERS
       |                     LLM / STT / OCR
  ARQ WORKERS
       |
  STT / OCR / INDEX / BOOK / EXPORT
```

Rules:

- Frontend talks only to FastAPI.
- Telegram bot talks only to FastAPI.
- Workers talk to FastAPI internals or shared backend services, never as a second source of truth.
- No client talks to PostgreSQL, Redis, or S3 except through signed URLs issued by the backend.
- Provider API keys stay on the server.

## 4. Runtime components

| Component | Responsibility |
|---|---|
| `frontend` | Next.js App Router UI, i18n, auth session handling, editor, dashboards |
| `backend` | Auth, authorization, domain logic, files metadata, search, AI gateway |
| `telegram_bot` | Capture UX, FSM, account linking, confirmation flows |
| `worker` | Long jobs: STT, OCR, embeddings, book analysis, export, reminders |
| `postgres` | System of record, FTS, pgvector |
| `redis` | Queue, rate limits, Telegram FSM, idempotency, short-lived caches |
| `minio` / S3 | Binary files |

Deployable processes for MVP:

1. Next.js
2. FastAPI
3. Telegram bot
4. ARQ worker
5. PostgreSQL
6. Redis
7. MinIO locally; S3-compatible storage in production

## 5. Module boundaries

Backend modules follow the PRD:

`auth`, `users`, `libraries`, `chapters`, `entries`, `attachments`, `tags`, `search`, `learning`, `vocabulary`, `speaking`, `writing`, `reminders`, `timeline`, `sharing`, `community`, `books`, `ai`.

Each module owns:

- `models.py`
- `schemas.py`
- `repository.py`
- `service.py`
- `router.py`
- `tests/`

Cross-module rules:

- Routers validate input and call services.
- Services enforce permissions and business rules.
- Repositories persist data and always receive an access scope.
- Modules do not import another module's repository. They call the other module's service.
- AI modules may read permitted user content through services. They never write library structure without an approval record.

### Capture

- A new thought creates a **new entry**.
- Continuing an old thought requires opening that entry.
- Telegram capture always ends in preview + confirm.
- Unconfirmed Telegram content stays in FSM/temporary storage and expires.

### Libraries

- Library is the top-level container.
- Chapters may nest through `parent_id`.
- Entries belong to one library and optionally one chapter.
- Default visibility is `private`.

### Learning

Recommended model:

- A Learning Space points to one Library of `kind=learning`.
- IELTS / subject structure is stored as chapters.
- Vocabulary, reviews, speaking responses, and writing submissions remain specialized records linked to the space.
- Reading and listening materials can attach files and notes, and can save words into Vocabulary.

This keeps search, sharing, and files unified while preserving learning-specific behavior.

### AI

AI is a backend capability with independent modules:

- Organizer
- Memory Search / RAG
- Thought Connections
- Weekly Reflection
- Time Machine
- Learning assistant
- Writing assistant
- Book Creator

Shared AI engine:

- LLM client interface
- Model router
- Prompt manager
- Token accounting
- Embedding service
- Retrieval and citations
- Output validation

No custom foundation model in v1.

### Books

Book Creator reads **only selected** libraries and files. Originals stay unchanged. Drafts, AI comments, and versions live on book tables.

## 6. Authentication and authorization

### Authentication

- Email + password with Argon2id.
- Google OAuth.
- Access token: short-lived JWT.
- Refresh token: opaque, stored hashed, rotated, httpOnly cookie for Web.
- Password recovery through a one-time hashed token.
- Telegram linking through a one-time hashed token and deep link. Telegram username is not identity proof.

### Authorization

Every private request is authorized on the server:

1. Authenticate the actor.
2. Load the resource.
3. Check owner, membership, share link, or public visibility.
4. Check the action: read, write, download, share, AI-use.
5. Deny by default.

Access matrix for libraries:

| Visibility | Owner | Member | Link holder | Other user |
|---|---|---|---|---|
| private | full | none unless invited | none | none |
| link | full | as invited | read if link valid | none |
| public | full | as invited | read | read |
| collaborative | full | by role | none unless also linked | none |

Roles: `owner`, `editor`, `viewer`.

Copying a public library creates a private copy owned by the reader.

## 7. Data flow: Web entry

1. User opens New Entry.
2. Frontend creates a draft through the API.
3. Autosave patches the current entry.
4. Manual save writes a version.
5. Optional AI Organizer returns suggestions only.
6. User may accept tags/library/chapter later.

## 8. Data flow: Telegram voice

1. Linked user sends voice.
2. Bot checks account link and update idempotency.
3. Bot downloads audio to a temporary object.
4. Backend creates a processing job.
5. Worker runs STT.
6. Bot shows transcript and allows edit.
7. User chooses library and optional chapter.
8. Bot shows preview.
9. User confirms.
10. FastAPI creates the entry and attachment.
11. Temporary processing audio is deleted by retention policy. If the entry type is voice and the product keeps the original recording, that retained file is a normal owned attachment, distinct from the temporary STT copy.

Unconfirmed transcripts never become library entries.

## 9. Background jobs

Use ARQ + Redis.

Job record: `processing_jobs`.

Job types for later milestones:

- `stt`
- `ocr`
- `extract_text`
- `embed_entry`
- `embed_attachment`
- `book_analyze`
- `book_export`
- `weekly_reflection`
- `reminder_dispatch`
- `cleanup_temp_files`

HTTP handlers enqueue work and return `job_id`. Clients poll `GET /api/v1/jobs/{job_id}`.

Workers retry with backoff. Permanent failure stores `error_message`. Jobs are owner-scoped.

## 10. Search

Two complementary indexes:

- Keyword: PostgreSQL full-text search.
- Semantic: pgvector embeddings of chunks.

Both queries always filter by access scope **before** ranking. RAG then answers only from retrieved chunks and returns source links. If retrieval is empty or weak, the assistant says the information was not found.

## 11. Files

- Browser and bot upload through backend-issued signed URLs, or bot uploads through backend.
- PostgreSQL stores metadata only.
- Object keys are random.
- MIME, extension, and size are validated.
- Downloads use short-lived signed URLs after an access check.

## 12. Frontend architecture

- Next.js App Router + TypeScript.
- Tailwind + shadcn/ui.
- Route groups for auth, app shell, and public share pages.
- Server Components for first load where useful; client components for editor and capture.
- API client with typed responses.
- Localization dictionaries for `uz`, `ru`, `en`. No hardcoded UI strings in components.
- Theme: light and dark.
- Command palette later, after core capture works.

Visual identity is not implemented in Tasks 1–8 beyond a clean, usable shell. Final visual design waits for D15.

## 13. Telegram architecture

- aiogram 3.
- Redis FSM.
- Handlers stay thin and call `api_client`.
- No bot-owned notes database.
- Account must be linked before capture.
- Confirmation is mandatory for new entries.

## 14. Privacy model

- New libraries are private.
- AI analysis can be disabled.
- Book Creator sees only selected sources.
- Weekly Reflection uses only permitted data and can be disabled.
- Account deletion and data export are first-class operations.
- Provider retention policies must be reviewed before promising confidentiality. The product can promise access control and non-publication; it cannot promise absolute secrecy of third-party model processing until contracts confirm it.

## 15. Non-functional targets for MVP

- Ordinary CRUD p95 should stay interactive on a single VPS.
- Long jobs never block request threads.
- Backups for PostgreSQL.
- Structured logs with request IDs.
- Rate limits on auth, capture, and AI.
- Tests: unit, integration, and later E2E for the MVP scenarios in PRD section 21.

## 16. What Task 0 does not include

- No frontend, backend, or bot implementation.
- No mock product screens presented as working features.
- No provider integration.
- No visual identity lock-in.
