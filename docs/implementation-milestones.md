# Implementation milestones

Work proceeds one task at a time. A task is done only when it meets the PRD Definition of Done for the slice it claims.

## Delivery principle

Web and Telegram ship in the first product release. Complex AI ships later. Implementation still moves in small verified steps.

## Milestone map

| Task | Name | Exit result |
|---|---|---|
| 0 | Architecture and planning | This document set, approved |
| 1 | Monorepo skeleton | Compose stack starts; health checks pass |
| 2 | Core database | Migrations and DB tests for knowledge tables |
| 3 | Auth and security | Register, login, Google, refresh, authz tests |
| 4 | Libraries and chapters | Real API + real pages |
| 5 | Entries and editor | Create, edit, autosave, versions, restore |
| 6 | Files and keyword search | Upload/download, metadata, search own entries |
| 7 | Telegram bot | Link account, capture with confirm, sync to web |
| 8 | Speech-to-text | Voice to editable transcript, confirm to save |
| — | **MVP gate** | PRD section 21 scenarios pass |
| 9 | Learning Space | Spaces, vocabulary, spaced repetition, speaking/writing/reading/listening |
| 10 | AI engine foundation | Provider interface, routing, logging, mocked tests that stay tests |
| 11 | RAG and AI search | Semantic search with citations and ownership filters |
| 12 | Organizer and connections | Suggestions + approval workflow |
| 13 | Reflection, Time Machine, reminders | Timezone-aware memory features |
| 14 | Book Creator | Import, analyze, draft, preview, export |
| 15 | Timeline and Knowledge Graph | Real relations, no demo graph |
| 16 | Sharing and community | Private by default, explicit publish |
| 17 | UI/UX and localization | Approved visual identity, uz/ru/en, responsive |
| 18 | Testing and release | Audit, E2E, deploy docs |

## Task 1 scope

Create:

- `frontend/`, `backend/`, `telegram_bot/`, `infrastructure/`, `docs/`
- Docker Compose with PostgreSQL, Redis, MinIO, API, web, bot stub optional
- `.env.example`, README, setup instructions
- health endpoints
- dedicated Git repository in `LEO/`

Do not implement libraries, auth screens, or AI.

## MVP gate

The first successful launch is Tasks 1–8, not the whole PRD.

Must work with real data:

- register
- create first library
- create a separate new entry
- edit an old entry
- restore a version
- upload and open a photo
- upload and keep a document
- link Telegram
- transcribe voice
- save only after confirm
- see the Telegram entry on the site
- deny another user's private data
- keyword-search own entries

## Sequencing notes

- Localization dictionaries should exist from the first real UI, even if Task 17 polishes design.
- Permission helpers land in Task 3 and are reused everywhere after that.
- File hooks for OCR/indexing can exist in Task 6 as job records without implementing OCR yet.
- Learning Space should reuse libraries, so Task 4/5 quality directly affects Task 9.
- No AI feature is marked complete with mocked answers in the product UI.

## Approval needed to leave Task 0

Confirm [open-decisions.md](./open-decisions.md), then Task 1 can start.
