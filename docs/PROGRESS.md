# LEO progress

Updated 2026-12-30. Branch `cursor/openai-model-migration-a7a8`.

## Phases
- [x] 0 Audit (reused earlier audits, filled gaps)
- [x] 1 Urgent model migration: code ready in PR; production switch pending
- [ ] 2 Core: login, notes, libraries, files, search, voice, bot to Mini App, saving bugs
- [ ] 3 Interface: all screen sizes, profile, password change, Telegram reset, delete account
- [ ] 4 Landing, pricing "Coming soon", draft privacy and terms, logo
- [ ] 5 Admin panel with 2FA
- [ ] 6 Security, limits, monitoring, backup and tested restore
- [ ] 7 docs/ROADMAP.md and docs/OPERATIONS.md; 8 Uzbek explainer video, then GO / NO-GO

## Phase 1 checklist
- [x] Verified OpenAI deprecations, migration quickstart, transcription guide
- [x] Defaults `gpt-6-luna` (`reasoning_effort=none`), `gpt-transcribe` (`languages[]`); keep `text-embedding-3-small`
- [x] Live on old models: Uzbek chat and embedding pass; `uz` transcription rejected (400 unsupported_language)
- [x] pytest 127, tsc, build, Playwright 44 pass; lint has 2 old errors (fixed in PR #13)
- [x] PR opened on this branch; not merged

## Audit (main 9e91247)
| Item | Status | Evidence |
| --- | --- | --- |
| AI models | partial | Live `GET /api/assistant/models`: `gpt-4.1`, `whisper-1`, `text-embedding-3-small` |
| AI, voice, upload | partial | Live checks passed in English; `whisper-1` rejects the `uz` hint |
| Notes, libraries | partial | Works; app loads latest 100 notes only |
| Google, Telegram, Mini App | partial | Local tests pass; no real login tested; Mini App loads notes once |
| Bot library choice | missing | `backend/app/api/telegram.py` saves to Inbox only |
| Phone layout | partial | 360px checks pass; no full live pass |
| Password change, delete account | missing | No routes in `backend/app/api/auth.py` |
| Password reset | broken | Both reset routes always return 503 |
| Landing | partial | FAQ and pricing exist; no privacy or terms pages |
| Admin, 2FA, plans | missing | No admin or billing code |
| Limits | partial | Daily AI limits; none on login or studio AI |
| Monitoring, backup | partial | No error monitoring; `ops/backup/` is for VPS only, no tested restore |

## Rules
- One phase at a time: branch, tests, PR, report, wait for OK. Never merge unasked.
- No secrets in output or git. New Alembic migrations only. UI in UZ, RU, EN.
- Tests use a local DB. Live checks only `leo-test-a@example.com`, `leo-test-b@example.com`; minimal AI calls.
- Update this file, commit and push after each step.

## Key files
- `backend/app/core/providers.py`, `backend/app/core/config.py`, `backend/.env.example`, `docker-compose.prod.yml`
- `backend/app/services/ai.py`, `backend/app/services/transcription.py`, `frontend/e2e/speech-stub.mjs`
- `backend/app/api/auth.py`, `backend/app/api/telegram.py`, `frontend/locales/`

## Corrections to the plan
- `docs/LEO_final_biznes_reja.docx` is absent from the repo; it is only in the project uploads.
- `gpt-4o-mini`, the old code default, also shuts down 2027-01-14.
- Uzbek: `whisper-1` rejects `uz`; OpenAI publishes no `uz` support for `gpt-transcribe`. Code retries without the hint.
- `whisper-1` to `gpt-transcribe` needs a code change (`languages`), so deploy before switching env.
- Env values override defaults: production needs `AI_MODEL` and `TRANSCRIPTION_MODEL` changed.
- Two test accounts are already approved. A simple quiz exists in `/learning`; backups exist for VPS.

## Next
User merges the PR, sets `AI_MODEL=gpt-6-luna` and `TRANSCRIPTION_MODEL=gpt-transcribe` in Vercel, redeploys, and tests Uzbek chat and voice. Start Phase 2 only after OK.
Blocked: Real calls to `gpt-6-luna` and `gpt-transcribe` need the Vercel env change; no local API key.
