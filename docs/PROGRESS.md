# LEO progress

Updated 2026-12-30. #19 and #21 live; #22 approved for merge after backup `backup-before-coins`.

## Phases (current order)
- [x] 0 Audit (reused earlier audits, filled gaps)
- [x] 1 Model migration: merged in PR #14; production switch pending (user sets env)
- [x] 5 Admin panel (chosen by the user to come next): merged in PR #15; live /admin is configured
- [x] Telegram shelves and Mini App login: PR #19, migration `a8e4f2c6b913`
- [x] Coins and Pro limits: PR #21
- [x] Account security: PR #22, migration `b5d1e7a3c948`
- [ ] 2 Core: login, notes, libraries, files, search, voice, bot to Mini App, saving bugs
- [ ] 3 Interface: all screen sizes, profile, password change, Telegram reset, delete account
- [ ] 4 Landing, pricing "Coming soon", draft privacy and terms, logo
- [ ] 6 Security, limits, monitoring, backup; 7 docs/ROADMAP.md and docs/OPERATIONS.md; 8 Uzbek explainer video, then GO / NO-GO

## Coins checklist (PR #21)
- [x] Backend: migration `c4e9a1b7d260` after `a8e4f2c6b913`, ledger, referrals, trial, limits, bot commands
- [x] Frontend: `/coins` for web and Mini App, admin coins, UZ, RU, EN
- [x] No second trial or bonus on re-registration; HMAC claims keyed from `JWT_SECRET`; later identities claimed at once
- [x] #19 live; #21 synced with main, single Alembic head `c4e9a1b7d260`

## Account security checklist (PR #22)
- [x] Migration `b5d1e7a3c948` after `c4e9a1b7d260` (single head): `rate_limit_events`, `reauth_proofs`, `users.sessions_revoked_at`
- [x] Password reset over SMTP, change and set password, delete account; UZ, RU, EN
- [x] Deletion claims identities first and leaves only keyed hashes in `reward_claims`
- [x] Tests: re-registration gets no coins and no trial; pre-launch migration test seeds with plain SQL
- [ ] User: set SMTP env vars in Vercel if missing, redeploy, give an address for one test reset

## Audit (main 9e91247)
| Item | Status | Evidence |
| --- | --- | --- |
| AI models | partial | Live on 2026-12-30: `gpt-4.1`, `whisper-1`, `text-embedding-3-small` |
| AI, voice, upload | partial | Live checks passed in English; `whisper-1` rejects the `uz` hint |
| Notes, libraries | partial | Works; app loads latest 100 notes only |
| Google, Telegram, Mini App | partial | Mini App sign-up and refresh in PR #19; local tests only |
| Bot library choice | done in PR #19 | `backend/app/services/telegram_shelves.py` |
| Phone layout | partial | 360px checks pass; no full live pass |
| Password change, delete account | done in PR #22 | `backend/app/api/account.py`; migration `b5d1e7a3c948` |
| Password reset | built in PR #22 | SMTP + STARTTLS; needs SMTP env vars and one live test |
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
- Account security: `backend/app/api/account.py`, `backend/app/services/account.py`, `mailer.py`, `rate_limit.py`
- Mini App: `backend/app/api/telegram_webapp.py`, `frontend/lib/telegram.ts`, `frontend/components/auth/mini-app-sign-in.tsx`

## Corrections to the plan
- Order changed by the user: admin panel (5), then coins. The user's coin spec overrides `docs/PLAN.md`.
- `docs/LEO_final_biznes_reja.docx` is absent from the repo; it is only in the project uploads.
- `gpt-4o-mini` also shuts down 2027-01-14. PR #14 is deployed; set `AI_MODEL` and `TRANSCRIPTION_MODEL`.
- `whisper-1` rejects `uz`; OpenAI publishes no `uz` support for `gpt-transcribe`.

## Next
Confirm SMTP env vars and send one live test reset to an address the user gives. Then ask about the next phase.
Blocked: Real calls to `gpt-6-luna` and `gpt-transcribe` wait for the Vercel env change.
