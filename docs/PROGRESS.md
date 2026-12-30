# LEO progress

Updated 2026-12-30. PRs #13 and #14 merged into main; PR #15 approved for merge.

## Phases (current order)
- [x] 0 Audit (reused earlier audits, filled gaps)
- [x] 1 Model migration: merged in PR #14; production switch pending (user sets env)
- [x] 5 Admin panel (chosen by the user to come next): PR #15 approved for merge; ADMIN_* env set in Vercel
- [ ] Coins (the phase after the admin panel)
- [ ] 2 Core: login, notes, libraries, files, search, voice, bot to Mini App, saving bugs
- [ ] 3 Interface: all screen sizes, profile, password change, Telegram reset, delete account
- [ ] 4 Landing, pricing "Coming soon", draft privacy and terms, logo
- [ ] 6 Security, limits, monitoring, backup; 7 docs/ROADMAP.md and docs/OPERATIONS.md; 8 Uzbek explainer video, then GO / NO-GO

## Admin panel checklist
- [x] Record new phase order
- [x] Backend: migration, admin login with 2FA, usage metering, admin API
- [x] Frontend: /admin in UZ, RU, EN
- [x] Setup docs
- [x] Browser check and full test suite: 142 backend and 46 browser tests pass locally
- [x] Open PR

## Audit (main 9e91247)
| Item | Status | Evidence |
| --- | --- | --- |
| AI models | partial | Live on 2026-12-30: `gpt-4.1`, `whisper-1`, `text-embedding-3-small` |
| AI, voice, upload | partial | Live checks passed in English; `whisper-1` rejects the `uz` hint |
| Notes, libraries | partial | Works; app loads latest 100 notes only |
| Google, Telegram, Mini App | partial | Local tests pass; no real login tested; Mini App loads notes once |
| Bot library choice | missing | `backend/app/api/telegram.py` saves to Inbox only |
| Phone layout | partial | 360px checks pass; no full live pass |
| Password change, delete account | built, awaiting merge | `backend/app/api/account.py`; migration `b5d1e7a3c948` |
| Password reset | built, awaiting merge | SMTP + STARTTLS; after merge redeploy and send one test reset |
| Landing | partial | FAQ and pricing exist; no privacy or terms pages |
| Admin, 2FA, plans | done in PR #15 | No payments; Pro is a label only |
| Limits | partial | Daily AI limits; none on user login or studio AI |
| Monitoring, backup | partial | No error monitoring; `ops/backup/` is for VPS only, no tested restore |

## Rules
- One phase at a time: branch, tests, PR, report, wait for OK. Never merge unasked.
- No secrets in output or git. New Alembic migrations only. UI in UZ, RU, EN.
- Tests use a local DB. Live checks only `leo-test-a@example.com`, `leo-test-b@example.com`; minimal AI calls.
- Admin never sees passwords or private note content. No payments.
- Update this file, commit and push after each step.

## Key files
- Admin: `backend/app/api/admin.py`, `backend/app/services/admin_auth.py`, `backend/app/services/metering.py`
- Admin UI: `frontend/app/admin/`, `frontend/locales/admin.ts`; setup in `README.md`
- Models: `backend/app/core/providers.py`, `backend/app/services/ai.py`, `backend/app/services/transcription.py`
- `backend/app/api/auth.py`, `backend/app/api/telegram.py`, `frontend/locales/`

## Corrections to the plan
- Order changed by the user: admin panel (5) now, then coins. Coins were only a roadmap item.
- `docs/LEO_final_biznes_reja.docx` is absent from the repo; it is only in the project uploads.
- `gpt-4o-mini` also shuts down 2027-01-14. PR #14 is deployed; set `AI_MODEL` and `TRANSCRIPTION_MODEL`.
- `whisper-1` rejects `uz`; OpenAI publishes no `uz` support for `gpt-transcribe`.

## Next
Finish live checks, then wait for OK before starting coins.
Blocked: Real calls to `gpt-6-luna` and `gpt-transcribe` wait for the Vercel env change.

## Account security (PR #22)
- [x] Migration `b5d1e7a3c948` (follows `a8d3e5f10c27`): `rate_limit_events`, `reauth_proofs`, `users.sessions_revoked_at`
- [x] Local tests: 155 backend and 54 Playwright pass; lint and build pass
- [x] Trial merge with #19 and #21 passes locally once migrations are chained
- [ ] Whichever of #19, #21, #22 merges later must point its `down_revision` at the current head
- [ ] Once all three are in: record coin reward claims when an email or Telegram id is added later
- [ ] User: back up the database, then OK to merge
