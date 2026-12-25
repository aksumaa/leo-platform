# Database ERD and design

PostgreSQL is the system of record. UUID primary keys. `timestamptz` in UTC. Soft delete with `deleted_at` for recoverable user content.

## 1. Core relationships

```mermaid
erDiagram
  users ||--o{ user_auth_accounts : has
  users ||--o| telegram_accounts : links
  users ||--o{ refresh_tokens : sessions
  users ||--o{ libraries : owns
  users ||--o{ tags : owns
  users ||--o| user_settings : has
  libraries ||--o{ chapters : contains
  chapters ||--o{ chapters : nests
  libraries ||--o{ entries : contains
  chapters ||--o{ entries : groups
  entries ||--o{ entry_versions : versions
  entries ||--o{ attachments : files
  entries ||--o{ entry_tags : tagged
  tags ||--o{ entry_tags : tagged
  entries ||--o{ entry_relations : source
  entries ||--o{ entry_relations : target
  libraries ||--o{ library_members : shared
  libraries ||--o{ library_share_links : links
  users ||--o{ processing_jobs : owns
```

## 2. Learning and books

```mermaid
erDiagram
  users ||--o{ learning_spaces : owns
  learning_spaces ||--|| libraries : backed_by
  learning_spaces ||--o{ vocabulary_items : words
  vocabulary_items ||--o{ vocabulary_reviews : reviews
  learning_spaces ||--o{ learning_materials : materials
  learning_materials ||--o{ learning_notes : notes
  learning_spaces ||--o{ speaking_responses : speaking
  learning_spaces ||--o{ writing_submissions : writing
  users ||--o{ books : owns
  books ||--o{ book_chapters : chapters
  books ||--o{ book_library_sources : sources
  books ||--o{ book_entry_sources : sources
  books ||--o{ book_analysis : analysis
  books ||--o{ book_exports : exports
  libraries ||--o{ book_library_sources : used_by
  entries ||--o{ book_entry_sources : used_by
```

## 3. AI memory

```mermaid
erDiagram
  users ||--o{ ai_conversations : owns
  ai_conversations ||--o{ ai_messages : messages
  ai_messages ||--o{ ai_sources : cites
  entries ||--o{ ai_sources : cited
  attachments ||--o{ ai_sources : cited
  users ||--o{ ai_memory_chunks : owns
  entries ||--o{ ai_memory_chunks : chunked
  attachments ||--o{ ai_memory_chunks : chunked
  ai_messages ||--o{ ai_feedback : rated
```

## 4. Ownership rule

Every private table carries `owner_id` or is reachable only through an owner-scoped parent.

Examples:

- `entries.owner_id`
- `libraries.owner_id`
- `attachments.owner_id`
- `chapters` inherit access from `library_id`
- `entry_versions` inherit access from `entry_id`

Queries for private data always include the access predicate. Fetching by UUID alone is not sufficient.

## 5. Baseline tables from the PRD

Keep the PRD tables:

- `users`
- `user_auth_accounts`
- `telegram_accounts`
- `libraries`
- `chapters`
- `entries`
- `entry_versions`
- `attachments`
- `tags`
- `entry_tags`
- `entry_relations`
- `processing_jobs`
- `learning_spaces`
- `vocabulary_items`
- `vocabulary_reviews`
- `learning_materials`
- `learning_notes`
- `speaking_responses`
- `writing_submissions`
- `books`
- `book_library_sources`
- `book_entry_sources`
- `book_chapters`
- `book_analysis`
- `book_exports`
- `ai_conversations`
- `ai_messages`
- `ai_sources`
- `ai_memory_chunks`
- `ai_feedback`
- `library_members`
- `library_share_links`
- `library_comments`
- `library_suggestions`
- `library_follows`
- `reminders`
- `notifications`
- `user_settings`
- `subscriptions`

## 6. Required corrections

| Change | Reason |
|---|---|
| `users.email` unique, citext or lowercased | Login identity |
| `users.password_hash` nullable | Email auth; Google-only users have none |
| `refresh_tokens` | Logout, rotation, reuse detection |
| `telegram_link_tokens` | One-time account linking |
| `libraries.is_favorite` | PRD feature missing from schema |
| `libraries.kind` | Distinguish personal vs learning containers |
| `learning_spaces.library_id` unique | One source of organization |
| `chapters.deleted_at` | Recover nested structure |
| unique tags per owner | Prevent duplicate tag names |
| `vocabulary_items.usage`, `review_status` | Match product fields |
| `audit_logs` | Share, delete, export, auth |
| FTS columns / indexes | Keyword search in MVP |
| job `attempt_count`, `max_attempts` | Reliable workers |
| Inbox library at onboarding | Capture always has a destination |

## 7. Important constraints

- `telegram_accounts.telegram_user_id` unique.
- `user_auth_accounts (provider, provider_user_id)` unique.
- `entry_tags (entry_id, tag_id)` primary key.
- `library_members (library_id, user_id)` unique.
- `library_follows (user_id, library_id)` unique.
- `book_library_sources (book_id, library_id)` unique.
- Share link stores `token_hash`, never the raw token.
- `ai_memory_chunks` indexed by `owner_id` plus vector index.
- Check constraints for enums: visibility, entry_type, source, job status, member role.

## 8. Indexes

Create indexes on:

- all foreign keys
- `entries (owner_id, updated_at desc)`
- `entries (library_id, chapter_id)`
- `entries (owner_id, is_favorite)`
- `libraries (owner_id, sort_order)`
- `vocabulary_reviews (owner_id, next_review_at)`
- `processing_jobs (status, created_at)`
- `notifications (owner_id, is_read, created_at)`
- GIN on FTS vectors
- HNSW or IVFFlat on embeddings, chosen when the embedding dimension is known

## 9. Delete and retention

- User-facing delete of libraries and entries is soft delete first.
- Hard delete runs later through a retention job, after export windows if needed.
- Temporary Telegram/STT audio has a short TTL and is physically deleted.
- Account deletion removes or anonymizes personal data and revokes tokens and share links.

## 10. Migration plan

Task 2 creates only the core knowledge tables:

users, auth accounts, telegram accounts, libraries, chapters, entries, versions, attachments, tags, relations, jobs, plus the auth/session tables required to support them.

Learning, books, AI, sharing, and billing tables arrive in their own milestones. Empty unused tables should not be created early just to match the full PRD.
