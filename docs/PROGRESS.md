# LEO progress

Updated: 2026-12-30. Branch `cursor/openai-model-migration-a7a8`. Do not merge until the user OKs.

## Phases

| Phase | Status |
| --- | --- |
| 0 Audit | Done from existing audits plus live model-name gap |
| 1 Urgent model migration | In progress |
| 2–8 | Not started. Wait for OK after this PR |

## Checklist

- [x] Reuse `existing-features.md`, `status-audit.md`, `live-feature-check.md`
- [x] Fill live `GET /api/assistant/models` gap with Test A
- [x] Verify OpenAI deprecations and transcription guide
- [x] Change code defaults and `languages` request field
- [x] Update tests and remaining docs
- [x] Related tests: `tests/test_providers.py` and `tests/test_voice.py` 49 passed
- [ ] Full suite once before the PR
- [ ] Live Uzbek chat and transcription on current production models
- [ ] Open one PR and stop

## Key rules

- Local DB for automated tests. Live checks: `leo-test-a@example.com`, `leo-test-b@example.com` only.
- Never print secrets. Do not change Vercel env from this agent. Do not start Phase 2.

## Key paths

- Defaults: `backend/app/core/providers.py`, `backend/app/core/config.py`, `backend/.env.example`, `docker-compose.prod.yml`
- Transcription: `backend/app/services/transcription.py` (`gpt-transcribe` sends `languages[]`, not `language`)
- Live models: `GET /api/assistant/models`

## Audit snapshot (Phase 0)

Reused store audits. Gap filled 2026-12-30 with Test A: production OpenAI `gpt-4.1`, embedding `text-embedding-3-small`, transcription `whisper-1`. Other Phase 0 rows stay in the store audits.

## Corrections to the plan

- Business plan file is in the store uploads, not repo `docs/LEO_final_biznes_reja.docx`.
- Plan prompt said start Phase 0 now; existing audits already cover it.
- Official replacements: `gpt-6-luna` (chat, shutdown 2027-01-14), `gpt-transcribe` (files, shutdown 2027-02-26). Keep `text-embedding-3-small`.
- Changing only `TRANSCRIPTION_MODEL` is not enough: `gpt-transcribe` needs `languages`.
- Production still uses env `gpt-4.1` and `whisper-1`. Code defaults do not change production until Vercel env is updated and redeployed.

## Next

Run the full suite once, then live Uzbek chat and transcription.

## Blocked

None.
