# LEO progress

Updated 2026-12-30. PRs #13-#15 live. Coins and Pro limits on branch `cursor/coins-pro-limits-6511`.

## Phases (current order)
- [x] 0 Audit (reused earlier audits, filled gaps)
- [x] 1 Model migration: merged in PR #14; production switch pending (user sets env)
- [x] 5 Admin panel (chosen by the user to come next): merged in PR #15; live /admin is configured
- [ ] Coins and Pro limits: built, waiting for DB backup and OK to merge
- [ ] 2 Core: login, notes, libraries, files, search, voice, bot to Mini App, saving bugs
- [ ] 3 Interface: all screen sizes, profile, password change, Telegram reset, delete account
- [ ] 4 Landing, pricing "Coming soon", draft privacy and terms, logo
- [ ] 6 Security, limits, monitoring, backup; 7 docs/ROADMAP.md and docs/OPERATIONS.md; 8 Uzbek explainer video, then GO / NO-GO

## Coins checklist
- [x] Backend: migration `c4e9a1b7d260`, ledger, referrals, trial, server limits, bot `/coins` and `/invite`
- [x] Frontend: `/coins` for web and Mini App, admin coins, UZ, RU, EN
- [x] Browser check and full test suite: 158 backend and 51 browser tests pass locally
- [ ] User: Neon backup, then OK to merge

## Audit (main 9e91247)
| Item | Status | Evidence |
| --- | --- | --- |
| AI models | partial | Live on 2026-12-30: `gpt-4.1`, `whisper-1`, `text-embedding-3-small` |
| AI, voice, upload | partial | Live checks passed in English; `whisper-1` rejects the `uz` hint |
| Notes, libraries | partial | Works; app loads latest 100 notes only |
| Google, Telegram, Mini App | partial | Local tests pass; no real login tested; Mini App loads notes once |
| Bot library choice | missing | `backend/app/api/telegram.py` saves to Inbox only |
| Phone layout | partial | 360px checks pass; no full live pass |
| Password change, delete account | missing | No routes in `backend/app/api/auth.py` |
| Password reset | broken | Both reset routes always return 503 |
| Landing | partial | FAQ and pricing exist; no privacy or terms pages |
| Admin, 2FA, plans | live | No payments; real Pro limits in the coins PR |
| Limits | partial | Plan limits incl. studio AI and storage in the coins PR; none on user login |
| Monitoring, backup | partial | No error monitoring; `ops/backup/` is for VPS only, no tested restore |

## Rules
- One phase at a time: branch, tests, PR, report, wait for OK. Never merge unasked.
- No secrets in output or git. New Alembic migrations only. UI in UZ, RU, EN.
- Tests use a local DB. Live checks only `leo-test-a@example.com`, `leo-test-b@example.com`; minimal AI calls.
- Admin never sees passwords or private note content. No payments.
- Update this file, commit and push after each step.

## Key files
- Coins: `backend/app/services/coins.py`, `usage.py`, `coins_bot.py`, `backend/app/api/coins.py`, `frontend/app/(app)/coins/`
- Admin: `backend/app/api/admin.py`, `frontend/app/admin/`; setup in `README.md`
- Models: `backend/app/core/providers.py`, `backend/app/services/ai.py`, `backend/app/services/transcription.py`
- `backend/app/api/auth.py`, `backend/app/api/telegram.py`, `frontend/locales/`

## Corrections to the plan
- Order changed by the user: admin panel (5), then coins. The user's coin spec overrides `docs/PLAN.md`.
- `docs/LEO_final_biznes_reja.docx` is absent from the repo; it is only in the project uploads.
- `gpt-4o-mini` also shuts down 2027-01-14. PR #14 is deployed; set `AI_MODEL` and `TRANSCRIPTION_MODEL`.
- `whisper-1` rejects `uz`; OpenAI publishes no `uz` support for `gpt-transcribe`.

## Next
Merge coins after backup and OK, run live checks, then ask about phase 2. PR #19 also adds a migration.
Blocked: Real calls to `gpt-6-luna` and `gpt-transcribe` wait for the Vercel env change.
