# LEO progress

Updated 2026-12-31. Previous main `d95c284`, Alembic head `b5d1e7a3c948`.

## Done, merged and live
- [x] #1–#15 and #17–#19, #21–#25 are merged. #20 (audit and roadmap) was closed unmerged.
- [x] Recent: #14 model code, #15 admin, #17 `docs/PLAN.md`, #18 and #25 mobile layout,
  #19 bot shelves + Mini App, #21 coins and Pro limits, #22 account security,
  #23 search and >100 notes, #24 admin reports.
- [x] #26 login rate limit (10 failed per email, 50 per IP in 15 min). Ships with this file.

## Half-done (open PRs, unmerged)
- [ ] #27 `cursor/admin-google-6511`: admin Google sign-in, password + code fallback.
  26 related backend tests and Vercel preview passed. Missing: full suite and Playwright, tag, merge,
  live check.

## Half-done (drafts, no PR, stacked in this order on an early #26 commit)
Each needs: merge main in, PR, full checks, tag, merge, live check.
- [ ] `cursor/legal-drafts-6511`: draft /privacy and /terms. Not tested.
- [ ] `cursor/landing-pricing-6511`: help section, "Coming soon" pricing, logo. Lint only.
- [ ] `cursor/monitoring-backup-6511`: monitoring, `/api/health/ready`, restore drill.
  Migration `d2f7a9c4e815`. Local restore drill passed (43 tables), lint ran; full suite missing.
- [ ] `cursor/resolve-reports-6511`: Resolve button. Migration `e8b3c6f1a274`.
  Only a few backend tests and lint ran; results not recorded.
- [ ] `cursor/docs-6511`: `ROADMAP.md`, `OPERATIONS.md`. Not reviewed; lacks admin Google sign-in.
- [ ] `cursor/video-script-6511`: `VIDEO_SCRIPT.md`. Not reviewed.

## Not started
- [ ] GO / NO-GO decision. Out of scope: payments, planner, AI book.

## Known issues and untested live
- Production keeps `gpt-4.1` and `whisper-1` (`gpt-4.1` shuts down 2027-01-14, `whisper-1` 2027-02-26).
- Uzbek transcription on `whisper-1` was unusable on 2 real FLEURS samples.
- Untested live: Google sign-in, real Telegram client, reset email, new models, production restore.

## User manual actions
1. By 2027-01-10 set `AI_MODEL=gpt-6-luna`, `TRANSCRIPTION_MODEL=gpt-transcribe` in Vercel,
   redeploy, then retest AI and Uzbek voice.
2. On your own account test Google login, the Telegram bot, the Mini App and one reset email.
3. Set an OpenAI spend limit and keep regular Neon backups.
4. After #27 ships: enable 2-step verification on the admin Google account and sign in at /admin.
   It reuses `https://leo-platform-orpin.vercel.app/api/auth/google/callback`; no new env.
5. Before public launch, review /privacy and /terms with a lawyer.

## Next step
Update #27 from main, run all checks, tag main, merge and check live.
Rules: one PR per item, tag main first, no force push, no secrets, local test DB.
