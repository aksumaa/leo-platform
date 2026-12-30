# LEO progress

Updated 2026-12-31. Work stopped at the user's request. Alembic head `b5d1e7a3c948`.

## Done and live
- [x] #14 model code, #15 admin, #19 bot shelves + Mini App, #21 coins and Pro limits
- [x] #22 account security, #23 search, #24 admin reports, #18 and #25 mobile layout
- [x] #17 `docs/PLAN.md`
- [x] #26 Login rate limit (10 failed attempts per email, 50 per IP in 15 min)
- [x] #27 Google sign-in for `/admin` (verified `ADMIN_EMAIL` only, 7-day session,
  password + code fallback). Ships with this file. Details in `README.md`.

## Unfinished: drafted, unmerged, not fully tested
Stacked in this order. Merge `main` into each, test and merge one at a time.
- [ ] `cursor/legal-drafts-6511`: draft /privacy and /terms in UZ, RU, EN
- [ ] `cursor/landing-pricing-6511`: how LEO helps, Free/Pro "Coming soon", logo and icons
- [ ] `cursor/monitoring-backup-6511`: error monitoring, `/api/health/ready`, restore drill
- [ ] `cursor/resolve-reports-6511`: Resolve button for admin reports
- [ ] `cursor/docs-6511`: `docs/ROADMAP.md` and `docs/OPERATIONS.md`
- [ ] `cursor/video-script-6511`: `docs/VIDEO_SCRIPT.md`
- [ ] GO / NO-GO decision (not started)

## Known issues and untested
- Production keeps `AI_MODEL=gpt-4.1` and `whisper-1` by choice. Switch by **2027-01-10**
  (`gpt-4.1` shuts down 2027-01-14, `whisper-1` 2027-02-26).
- Uzbek transcription fails on `whisper-1`: 2 real FLEURS samples came back unusable.
- Untested live: Google sign-in (user and admin), real Telegram client, reset email,
  `gpt-6-luna` and `gpt-transcribe`, login lockout (skipped to keep test accounts open).
- No error monitoring and no tested restore of the production DB.

## User manual actions
1. Turn on 2-step verification for the admin Google account: Google sign-in skips the code.
2. Sign in at `/admin` with Google. It reuses
   `https://leo-platform-orpin.vercel.app/api/auth/google/callback`; no new Vercel env.
3. By 2027-01-10 set `AI_MODEL=gpt-6-luna`, `TRANSCRIPTION_MODEL=gpt-transcribe` in Vercel,
   redeploy, then retest AI and Uzbek voice.
4. On your own account test Google login, the Telegram bot, the Mini App and one reset email.
5. Set an OpenAI spend limit and keep regular Neon backups.

## Rules
- One PR per item. Merge only when backend tests, tsc, lint, build and Playwright pass. Tag main first.
- No force push, no secrets in output. UI in UZ, RU, EN. Tests on a local DB.

## Next step
User tests admin Google sign-in and switches the AI models. When work resumes,
start with `cursor/legal-drafts-6511`.
