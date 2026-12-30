# LEO progress

Updated 2026-12-31. Alembic head `b5d1e7a3c948`. Checked items ship with the PR named.

## Done and live
- [x] #14 model code, #15 admin, #19 bot shelves + Mini App, #21 coins and Pro limits
- [x] #22 account security, #23 search, #24 admin reports, #18 and #25 mobile layout
- [x] #17 `docs/PLAN.md` (merged at `d95c284`)
- [x] 1. Login rate limit (10 per email, 50 per IP in 15 min) (#26)
- [x] Google sign-in for /admin, 7-day session, password + code fallback (#27)

## Unfinished
- [ ] 2. Draft /privacy and /terms in UZ, RU, EN
- [ ] 3. Landing: how LEO helps, Free/Pro "Coming soon", logo and icons
- [ ] 4. Error monitoring in /admin, /api/health/ready, restore drill passed locally
- [ ] 5. Resolve button for admin reports
- [ ] 6. docs/ROADMAP.md and docs/OPERATIONS.md
- [ ] 7. docs/VIDEO_SCRIPT.md and GO / NO-GO

## Blockers
- Production keeps `AI_MODEL=gpt-4.1` and `whisper-1` by choice. Switch by **2027-01-10**
  (`gpt-4.1` shuts down 2027-01-14, `whisper-1` 2027-02-26).
- Uzbek transcription fails on `whisper-1`: 2 real FLEURS samples came back unusable.
- Google login (user and admin), real Telegram client and reset email are untested live.

## User manual actions
1. Enable 2-step verification on the admin Google account, then sign in at /admin with Google.
   It reuses `https://leo-platform-orpin.vercel.app/api/auth/google/callback`; no new env.
2. On your own account test Google login, the Telegram bot, the Mini App and one reset email.
3. By 2027-01-10 set `AI_MODEL=gpt-6-luna`, `TRANSCRIPTION_MODEL=gpt-transcribe` in Vercel, redeploy, retest.
4. Invite 5–10 testers and tell them Uzbek voice input is not ready.
5. Fill in the bracketed parts of /privacy and /terms and review them with a lawyer.
6. Set an OpenAI spend limit and keep regular Neon or `ops/backup/backup.sh` backups.

## Open branches and PRs
- `cursor/legal-drafts-6511` (prepared, no PR yet)
- `cursor/landing-pricing-6511` (prepared, no PR yet)
- `cursor/monitoring-backup-6511` (prepared, no PR yet)
- `cursor/resolve-reports-6511` (prepared, no PR yet)
- `cursor/docs-6511` (prepared, no PR yet)
- `cursor/video-script-6511` (prepared, no PR yet)

## Rules
- One PR per item. Merge only when backend tests, tsc, lint, build and Playwright pass. Tag main first.
- No force push, no secrets in output. UI in UZ, RU, EN. Tests on a local DB.
- Ask only for new env variables, paid services or deleting data.

## Next step
Test and merge item 2: Draft /privacy and /terms in UZ, RU, EN.
