# LEO roadmap

Order and dependencies for the next features. Business context is in `docs/PLAN.md`.
The coin rules and limits that shipped in `README.md` override the plan.

## Already shipped
- Coins, referrals, 30-day Pro trial and server-enforced Free/Pro limits.
- Admin panel with 2FA, manual Pro, report handling and error monitoring.
- Password reset and change, account deletion, login rate limit.
- Book studio basics (analyze, outline, draft, revise, versions, PDF/DOCX) and a simple vocabulary quiz.

## Order

| # | Item | Depends on | Done when |
| --- | --- | --- | --- |
| 0 | Switch AI models by 2027-01-10 | Nothing | Uzbek chat and real Uzbek speech work in production |
| 1 | Closed beta with 5–10 people | 0, manual checks in `docs/PROGRESS.md` | A week of use with no blocking errors |
| 2 | Planner: goals, habits, reminders, simple stats | 1; Telegram bot for reminders | Testers return after 7 days |
| 3 | Quiz: AI-made quizzes and flashcards from notes, review in the bot | 0; usage limits for quiz generation | A quiz is built from a user's notes and counts toward limits |
| 4 | Coins, next step: rewards for planner streaks and quizzes, abuse review | 2, 3 | Rewards are capped and visible in the admin ledger |
| 5 | Pro payments by card | Legal review, tax check, commercial hosting, final prices | A test payment opens Pro, renews and refunds end to end |
| 6 | AI book: guided interview, approval of each draft, cover, page flip | 0; 5 for paid packages | No draft replaces text without the author's approval |

Items 2 and 3 can swap places. Item 5 can start earlier once its legal and hosting prerequisites are met.

## Notes per item

### 0. Model switch
Set `AI_MODEL=gpt-6-luna` and `TRANSCRIPTION_MODEL=gpt-transcribe` in Vercel and redeploy.
OpenAI shuts down `gpt-4.1` on 2027-01-14 and `whisper-1` on 2027-02-26.

### 2. Planner
Needs new tables and a scheduler for reminders. Decide the Free habit limit before building.

### 3. Quiz
Extends the existing `/learning` cards and vocabulary test. Reuse `backend/app/services/usage.py` for limits.

### 4. Coins
Extend `backend/app/services/coins.py`. Keep every balance change in `coin_ledger`. Coins stay non-cash.

### 5. Card payments
- Final privacy policy and terms, reviewed by a lawyer.
- Tax and fiscal receipt rules confirmed by an accountant.
- Vercel Pro or a VPS (`docs/vps-coolify-migration.md`); Vercel Hobby is for non-commercial use.
- A payment provider, signed webhooks, idempotent handling and refunds. LEO should not store card numbers.
- Digital goods inside Telegram must use Telegram Stars, so keep card checkout out of the Mini App.
- Replace "Coming soon" in `frontend/locales/landing-extra.ts` with the final prices.

### 6. AI book
Builds on `backend/app/api/studio.py`. The AI must not invent events, and the author approves each draft.
