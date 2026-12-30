# LEO progress

Updated 2026-12-30. PRs #13, #14, #15 merged into main (`547393e`) and deployed.

## Phases (current order)
- [x] 0 Audit (reused earlier audits, filled gaps)
- [x] 1 Model migration: merged in PR #14; production switch pending (user sets env)
- [x] 5 Admin panel (chosen by the user to come next): merged in PR #15; live /admin is configured
- [ ] Coins (the phase after the admin panel)
- [ ] 2 Core: login, notes, libraries, files, search, voice, bot to Mini App, saving bugs
- [ ] 3 Interface: all screen sizes, profile, password change, Telegram reset, delete account
- [ ] 4 Landing, pricing "Coming soon", draft privacy and terms, logo
- [ ] 6 Security, limits, monitoring, backup; 7 docs/ROADMAP.md and docs/OPERATIONS.md; 8 Uzbek explainer video, then GO / NO-GO

## Telegram shelves and Mini App login (PR #19)
- [x] Merge main; migration `a8e4f2c6b913` follows `a8d3e5f10c27`
- [x] `/api/auth/credentials` rejects accounts that already have an email or Google sign-in
- [x] Bot: shelf choice, new shelf, undo, default shelf, Open button
- [x] Mini App: sign-up, linking, credentials form, specific errors, refresh on focus
- [x] Local tests: 161 backend and 52 Playwright pass; lint and build pass
- [ ] User: back up the production database, then approve the merge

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
| Google, Telegram, Mini App | partial | Mini App sign-up and refresh in PR #19; local tests only |
| Bot library choice | done in PR #19 | `backend/app/services/telegram_shelves.py` |
| Phone layout | partial | 360px checks pass; no full live pass |
| Password change, delete account | missing | No routes in `backend/app/api/auth.py` |
| Password reset | broken | Both reset routes always return 503 |
| Landing | partial | FAQ and pricing exist; no privacy or terms pages |
| Admin, 2FA, plans | live | No payments; Pro is a label only |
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
- Mini App: `backend/app/api/telegram_webapp.py`, `frontend/lib/telegram.ts`, `frontend/components/auth/mini-app-sign-in.tsx`

## Corrections to the plan
- Order changed by the user: admin panel (5) now, then coins. Coins were only a roadmap item.
- `docs/LEO_final_biznes_reja.docx` is absent from the repo; it is only in the project uploads.
- `gpt-4o-mini` also shuts down 2027-01-14. PR #14 is deployed; set `AI_MODEL` and `TRANSCRIPTION_MODEL`.
- `whisper-1` rejects `uz`; OpenAI publishes no `uz` support for `gpt-transcribe`.

## Next
Wait for the database backup and OK to merge PR #19 (expected Alembic head `a8e4f2c6b913`). Then wait for OK before starting coins.
Blocked: Real calls to `gpt-6-luna` and `gpt-transcribe` wait for the Vercel env change.
