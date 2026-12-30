# LEO progress

Updated 2026-12-31. main `d95c284`, Alembic head `b5d1e7a3c948`.

## Done and live
- [x] #14 model migration code, #15 admin panel, #24 admin reports
- [x] #19 bot shelves and Mini App login, #21 coins and Pro limits
- [x] #22 password reset/change, account deletion; #23 search and >100 notes
- [x] #18 mobile layout, #25 mobile shelves and tab bar
- [x] #17 `docs/PLAN.md` (merged at `d95c284`)

## Unfinished
- [ ] 1 Login rate limit: coded, PR #26, checks running
- [ ] 2 Draft privacy and terms: coded, not tested
- [ ] 3 Landing help, Free/Pro "Coming soon", logo: coded, not tested
- [ ] 4 Free error monitoring and a tested restore on a non-production DB
- [ ] 5 "Resolve" button for admin reports
- [ ] 6 PROGRESS.md, ROADMAP.md, OPERATIONS.md
- [ ] 7 Uzbek explainer video script, then GO / NO-GO

## Blockers
- None for this checklist.
- Production keeps `AI_MODEL=gpt-4.1` and `whisper-1`. Switch by **2027-01-10**
  (`gpt-4.1` shuts down 2027-01-14, `whisper-1` 2027-02-26).

## User manual actions
1. By 2027-01-10 set `AI_MODEL=gpt-6-luna` and `TRANSCRIPTION_MODEL=gpt-transcribe` in Vercel, redeploy, test Uzbek chat and voice.
2. Review the draft privacy policy and terms with a lawyer.
3. Test Google login, the Telegram bot, the Mini App and one reset email on your own account.

## Open branches and PRs
- PR #26 `cursor/login-rate-limit-6511`
- `cursor/legal-drafts-6511` (no PR yet, stacked on #26)
- `cursor/landing-pricing-6511` (no PR yet, stacked on the legal branch)

## Rules
- One item at a time, one PR each. Merge only after backend tests, tsc, lint, build and Playwright pass.
- Tag main before each merge. No force push. No secrets in output or git.
- Migrations: only a nullable column or one with a default.
- Ask only for new env variables, paid services or deleting data.
- UI in UZ, RU, EN. Tests on a local DB. Live checks only on the two test accounts.

## Next step
Finish checks for PR #26, tag main, merge, then test and merge item 2.
