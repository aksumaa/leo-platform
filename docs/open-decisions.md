# Open decisions

These items block a clean Task 1 start. Recommended defaults are listed so approval can be fast.

## Must confirm before Task 1

| ID | Decision | Recommended default | Why it matters |
|---|---|---|---|
| D1 | Product name | Keep repo name `LEO`. Do not ship `MINDORA`. | PRD forbids treating MINDORA as approved. UI copy, emails, and bot username depend on this. |
| D2 | Background jobs | **ARQ + Redis**, not Celery | FastAPI is async. ARQ is simpler, asyncio-native, and enough for STT, OCR, RAG, and book analysis. |
| D3 | Learning Space model | Learning Space is a specialized workspace **backed by a Library** (`learning_spaces.library_id`) | Avoids two competing organization systems. IELTS chapters become library chapters. Vocabulary, speaking, and writing stay specialized tables. |
| D4 | Default locale | `ru`, with `uz` and `en` available from the first UI shell | User communication and PRD are Russian. Localization files should exist before screens multiply. |
| D5 | Local object storage | **MinIO** in Docker Compose | Matches S3-compatible production storage without requiring cloud credentials on day one. |
| D6 | Telegram transport | Long polling in local development, webhook in production | Faster local setup. Production still uses the signed webhook from the PRD. |

## Must confirm before the related later task

| ID | Decision | Needed by | Recommended default |
|---|---|---|---|
| D7 | Email delivery provider | Task 3 | Provider with SMTP or API, secrets only in env |
| D8 | Google OAuth credentials | Task 3 | Google Cloud OAuth client for web |
| D9 | STT provider | Task 8 | Provider with multilingual support, including Russian |
| D10 | LLM + embedding provider | Task 10 | One primary LLM API plus a dedicated embedding model |
| D11 | OCR provider | Task 6 hooks / Task 14 | OCR that can read Russian and English documents |
| D12 | Production S3 provider | Task 6 / release | Any S3-compatible provider with signed URLs |
| D13 | Production host | Task 18 | Frontend on Vercel, backend/bot/workers/Postgres/Redis/MinIO on one VPS for MVP |
| D14 | Public bot username | Task 7 | Chosen after product name |
| D15 | Visual identity | Task 17 | Approve name, logo, and palette before final UI |

## Schema corrections proposed for approval

The PRD schema is the baseline. These additions close gaps that would otherwise appear during Tasks 2–8:

1. `users.password_hash` nullable. Google-only accounts have no password.
2. `refresh_tokens` with hashed token, rotation, expiry, and revoke.
3. `telegram_link_tokens` with hashed one-time token and expiry.
4. `libraries.is_favorite`.
5. `libraries.kind`: `personal` or `learning`.
6. `learning_spaces.library_id`.
7. `chapters.deleted_at`.
8. Unique `(owner_id, lower(name))` on `tags`.
9. `vocabulary_items.usage` and `review_status`.
10. `processed_telegram_updates` or Redis idempotency keys for `update_id`.
11. `audit_logs` for share, delete, export, and auth events.
12. `entry_drafts` **or** a documented autosave policy: autosave updates current content; explicit save writes `entry_versions`.
13. Full-text `tsvector` columns on entries, generated and indexed.
14. `ai_memory_chunks.embedding` dimension stored in config, not hardcoded in application logic.
15. Inbox library created at onboarding, so capture always has a destination.

## Approval

Reply with:

- Approved as proposed
- Approved with changes: list the decision IDs
- Hold Task 1
