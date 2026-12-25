# API plan

Base path: `/api/v1`. REST for resource operations. Long AI and media work returns a job.

## 1. Conventions

### Auth

- Web: access JWT in memory or Authorization header; refresh token in httpOnly Secure cookie.
- Telegram bot: service authentication plus the linked `user_id`. The bot never impersonates by username.
- Public share links use a dedicated unguessable token, not a user session.

### Response envelope

```json
{
  "success": true,
  "data": {},
  "message": "Entry created successfully"
}
```

Error envelope:

```json
{
  "success": false,
  "error": {
    "code": "FORBIDDEN",
    "message": "You do not have access to this library",
    "details": {}
  }
}
```

### List conventions

- `page`, `page_size` or cursor pagination. Cursor is preferred for entries and timeline.
- `sort`, `order`
- filters as query params: `library_id`, `chapter_id`, `tag`, `q`, `favorite`
- default page size 20, max 100

### Status codes

- `200` read/update
- `201` create
- `202` accepted job
- `204` delete with empty body, or `200` with envelope if the project standardizes on envelopes
- `400` validation
- `401` unauthenticated
- `403` authenticated but forbidden
- `404` missing **or** hidden private resource
- `409` conflict
- `429` rate limited

Private resources belonging to another user return `404` to avoid existence leaks.

### Idempotency

- Telegram updates: store processed `update_id`.
- Confirm-save endpoints accept an idempotency key from the bot FSM session.
- Upload confirm is idempotent on `storage_key`.

## 2. Endpoint groups

The PRD endpoint list is accepted as the target surface. Implementation is milestone-based.

### Task 3 — Auth and users

```text
POST   /api/v1/auth/register
POST   /api/v1/auth/login
POST   /api/v1/auth/logout
POST   /api/v1/auth/refresh
POST   /api/v1/auth/google
GET    /api/v1/auth/me
POST   /api/v1/auth/forgot-password
POST   /api/v1/auth/reset-password

GET    /api/v1/users/me
PATCH  /api/v1/users/me
GET    /api/v1/users/me/settings
PATCH  /api/v1/users/me/settings
DELETE /api/v1/users/me
```

### Task 4 — Libraries and chapters

```text
GET    /api/v1/libraries
POST   /api/v1/libraries
GET    /api/v1/libraries/{library_id}
PATCH  /api/v1/libraries/{library_id}
DELETE /api/v1/libraries/{library_id}
POST   /api/v1/libraries/{library_id}/duplicate
POST   /api/v1/libraries/{library_id}/favorite

GET    /api/v1/libraries/{library_id}/chapters
POST   /api/v1/libraries/{library_id}/chapters
GET    /api/v1/chapters/{chapter_id}
PATCH  /api/v1/chapters/{chapter_id}
DELETE /api/v1/chapters/{chapter_id}
POST   /api/v1/chapters/{chapter_id}/reorder
```

### Task 5 — Entries, tags, versions

```text
GET    /api/v1/entries
POST   /api/v1/entries
GET    /api/v1/entries/{entry_id}
PATCH  /api/v1/entries/{entry_id}
DELETE /api/v1/entries/{entry_id}
GET    /api/v1/entries/{entry_id}/versions
POST   /api/v1/entries/{entry_id}/restore/{version_id}
POST   /api/v1/entries/{entry_id}/move
POST   /api/v1/entries/{entry_id}/favorite

GET    /api/v1/tags
POST   /api/v1/tags
PATCH  /api/v1/tags/{tag_id}
DELETE /api/v1/tags/{tag_id}
PUT    /api/v1/entries/{entry_id}/tags
```

Autosave uses `PATCH /entries/{id}` with a draft flag or a dedicated `PUT /entries/{id}/draft`. Explicit save creates a version.

### Task 6 — Attachments and search

```text
POST   /api/v1/attachments/upload-url
POST   /api/v1/attachments/confirm
GET    /api/v1/attachments/{attachment_id}
GET    /api/v1/attachments/{attachment_id}/download-url
DELETE /api/v1/attachments/{attachment_id}

GET    /api/v1/search
GET    /api/v1/search/entries
GET    /api/v1/search/libraries
GET    /api/v1/search/tags
```

Keyword search ships in MVP. `POST /api/v1/search/semantic` waits for Task 11.

### Task 7–8 — Telegram and jobs

```text
POST   /api/v1/integrations/telegram/connect
POST   /api/v1/integrations/telegram/disconnect
GET    /api/v1/integrations/telegram/status
POST   /api/v1/webhooks/telegram

POST   /api/v1/integrations/telegram/link/start
POST   /api/v1/integrations/telegram/link/complete

GET    /api/v1/jobs/{job_id}
POST   /api/v1/speech/transcribe
```

The webhook verifies a secret token and ignores duplicate updates.

Bot-facing capture endpoints may reuse public entry/attachment APIs with the linked user identity. Extra bot endpoints are allowed only if they reduce confirmation-state bugs.

### Later groups

Learning, vocabulary, speaking, writing, AI, books, timeline, reminders, sharing, and community keep the PRD paths, with these additions:

```text
POST   /api/v1/ai/organize/{suggestion_id}/approve
POST   /api/v1/ai/organize/{suggestion_id}/reject
GET    /api/v1/users/me/export
POST   /api/v1/libraries/{id}/share/revoke
```

AI organizer writes suggestions. Approval endpoints perform the mutation.

## 3. Permission checks per write

| Action | Check |
|---|---|
| Create entry | authenticated + library writable |
| Update entry | owner or editor |
| Move entry | write access to source and destination |
| Upload | owner of target entry/library |
| Download | read access to parent resource |
| Share library | owner only |
| Community comment | library is public or collaborative and readable |
| AI search | authenticated; retrieval limited to readable content |
| Book analyze | owner; sources limited to selected libraries/files |

## 4. Versioning and compatibility

- Breaking changes require `/api/v2`.
- OpenAPI is generated from FastAPI and treated as the contract for frontend and bot.
- Frontend and bot pin to `/api/v1`.

## 5. Rate limits for MVP

- Login and password reset: tight per IP and account.
- Entry create: per user, high enough for daily capture.
- Upload URL: per user.
- Telegram webhook: per bot secret path, plus update idempotency.
- AI endpoints later: per user and plan.
