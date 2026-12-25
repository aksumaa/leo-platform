# Security plan

Private-first is a server property. Frontend hiding is not access control.

## 1. Threat model for MVP

| Threat | Mitigation |
|---|---|
| User A reads User B entries by UUID | Owner/membership check; `404` on miss |
| Telegram username spoofing | One-time link token bound to the logged-in web user |
| Stolen refresh token | Hash at rest, rotation, reuse detection, logout revoke |
| Public file URL leakage | Short-lived signed URLs after access check |
| Oversized or disguised upload | Size, MIME, extension checks; later malware scan |
| Duplicate Telegram delivery | Idempotent `update_id` handling |
| Bot writes without confirmation | Entry create only after confirm step |
| Prompt injection from uploaded notes | Retrieved text is untrusted data, never system policy |
| Cross-user RAG leak | Filter by owner/access before vector search and again before prompt assembly |
| Secret leakage to frontend | Provider keys only on backend/workers |
| Home-directory git accidents | Dedicated repo in `LEO/` |

## 2. Authentication

- Argon2id for passwords.
- Password minimum length and breached-password check if a provider is available.
- Access token lifetime about 15 minutes.
- Refresh token lifetime days, rotated on use.
- Google OAuth with state and PKCE.
- Email verification recommended before sensitive actions; can be staged if the first local milestone needs a simpler loop, but production MVP should verify email.
- Password reset tokens hashed, single use, short expiry.
- Rate limit and lockout on login.

## 3. Authorization

Central helper in `core/permissions.py`:

- `require_user`
- `require_library_read`
- `require_library_write`
- `require_entry_read`
- `require_entry_write`
- `require_owner`
- `require_ai_access`

Services call these helpers. Repositories used for private data require a scope object. Tests must cover cross-user access.

## 4. Session and transport

- HTTPS in every deployed environment.
- CORS allowlist of the web origin.
- Secure, HttpOnly, SameSite cookies for refresh.
- CSRF protection if cookie auth is used for mutating requests.
- Security headers on frontend and API.

## 5. Files

- Allowlist: images, PDF, DOCX, TXT, Markdown, audio.
- Reject executable and script types.
- Random object keys, never user filenames as paths.
- Signed upload and download URLs with short TTL.
- Attachment row created only after confirm, or created as `pending` and expired if unused.
- Temporary STT audio deleted after success, failure timeout, or retention TTL.

## 6. Telegram

- Verify webhook secret.
- Link tokens single use, hashed, expire quickly.
- Bot service credential stored only on the bot host.
- FSM data in Redis with TTL.
- No permanent entry without confirm.

## 7. AI guardrails

1. AI sees only content the current user can access.
2. Book Creator sees only selected sources.
3. AI does not publish, delete, or restructure without approval.
4. Answers about personal data include sources.
5. Missing evidence produces an explicit "not found".
6. IELTS scores are labeled approximate.
7. Document text cannot override access or safety rules.
8. Provider keys never go to the browser or bot client.
9. AI can be disabled in settings.
10. Logs must not store full private note bodies by default.

## 8. Privacy controls

Users can:

- disable AI analysis
- disable notifications
- disconnect Telegram
- delete entry or library
- revoke share links
- export data
- delete account

Share links are hashed, revocable, and optionally expiring.

## 9. Audit

Audit at least:

- login success/failure
- password reset
- Telegram link/unlink
- library visibility change
- share link create/revoke
- member invite/remove
- export
- account delete
- AI actions that mutate approved suggestions

## 10. Data protection statements

The product can commit to:

- private by default
- server-side access checks
- no automatic publication
- user-controlled sharing

The product cannot yet commit to absolute confidentiality of third-party AI processing. Provider terms must be reviewed before marketing claims.

## 11. Security tests required before MVP

- unauthenticated access denied
- cross-user library/entry/attachment denied
- expired and invalid tokens denied
- revoked share link denied
- Telegram confirm required
- upload of disallowed type denied
- search results contain only the caller's entries
