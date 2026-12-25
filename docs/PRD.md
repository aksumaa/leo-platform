# Product Requirements Document

Source: product brief provided for Task 0. Working repository name: LEO. Product name is not approved. MINDORA is not an approved name.

## 1. Product vision

### 1.1 Problem

People save large amounts of information every day:

- Thoughts and personal observations in notes.
- Voice messages to themselves in Telegram.
- Photos, documents, and PDFs.
- Useful words and expressions while learning languages.
- Study materials, formulas, solutions, and code.
- Project and business ideas.
- Memories, plans, and life lessons.

This information lives in different places. Later it becomes hard to find, recover context, or turn accumulated material into a finished result.

Example: a person wants to write a book, but thoughts are scattered across hundreds of notes. Or they study English, but useful words, expressions, and examples live in different documents.

### 1.2 Solution

A single platform where the user can:

1. Collect important information in one place.
2. Create personal libraries and chapters.
3. Save text, voice, photos, and documents.
4. Continue editing any entry at any time.
5. Find information with ordinary search and AI.
6. Study and track progress.
7. Turn notes into books, structured documents, and study materials.
8. Use the platform through the website and Telegram.
9. Optionally share selected libraries with others.

### 1.3 Audience

| Audience | Main need |
|---|---|
| Students | Notes, textbooks, languages, exams |
| Language learners | Vocabulary, Speaking, Writing |
| Authors | Collect thoughts and write books |
| Developers | Code, algorithms, technical knowledge |
| Entrepreneurs | Ideas, plans, research |
| Everyday users | Personal thoughts, memories, plans |
| Researchers | Documents, sources, connections |

### 1.4 Principles

- Private by default: personal materials are not published automatically.
- User owns data: the user controls materials.
- AI assists, user decides: AI proposes; the user confirms important changes.
- One source of truth: website and Telegram use one database.
- Everything is searchable: by words, meaning, and context.
- Preserve original: original entries survive AI processing.
- Easy daily use: saving a thought should be easier than opening a text editor.

## 2. Functional modules

### 2.1 Personal Libraries

The main storage system. Users can create any number of libraries.

Examples: My Book, Islam, Friends, Life Lessons, Ideas, Personal Diary, University, Programming, English, Business.

Capabilities: create; title, description, cover; icon and color; chapters and subcategories; entries; photos and documents; search inside a library; tags and filters; move entries between chapters; archive and delete; favorite libraries; display order; change history; continue editing.

Structure is flexible. The user decides how to organize materials.

### 2.2 Notes and entries

Each entry is a separate object.

Types: text note, voice note, image, document, PDF, link, learning note, book chapter draft, code snippet.

Capabilities: automatic created/updated timestamps; edit anytime; continue an old entry; autosave draft; manual save; formatting; headings, lists, quotes, emphasis; multiple attachments; tags; favorites; relations; version history; restore; move to another library or chapter.

Rule: a new thought creates a new entry by default. To continue an old entry, the user opens and edits it.

### 2.3 Telegram Capture

Telegram is a full client of the platform, not a separate store. Main scenario: save quickly without opening the site.

| Action | Behavior |
|---|---|
| Text | Create a new entry |
| Voice | Speech to text |
| Photo | Save image |
| PDF | Save document |
| Document | Save file |
| Link | Save link |
| Command | Manage libraries and entries |

Voice flow: receive audio, transcribe, show text, allow edit, choose library and optional chapter, preview, confirm, then save. Voice content must not be saved to a library without confirmation. Temporary audio may exist during processing and must be deleted after processing or TTL.

Commands: `/start`, `/help`, `/libraries`, `/new`, `/search`, `/recent`, `/favorites`, `/settings`.

Buttons: Save, Edit text, Choose library, Choose chapter, Confirm, Cancel, Open on website.

Web and Telegram use one Backend API and one PostgreSQL database.

## 3. Learning Space

A separate major area for any subject or skill, not only IELTS.

Dashboard shows active spaces, recent topics, learned words, review progress, recent notes, today's tasks, and study stats.

IELTS workspace covers Vocabulary, Speaking, Writing, Reading, and Listening with the nested structure from the brief.

Vocabulary item fields: word, translation, definition, synonyms, antonyms, examples, usage, topic, difficulty, personal example, source, date added, review status.

AI can explain meaning, compare synonyms, suggest examples, check a sentence, explain natural usage, suggest speaking expressions, and create tests.

Spaced repetition uses Easy / Good / Hard / Again. The algorithm is a separate service.

Speaking, Writing, Reading, and Listening follow the brief. AI feedback on writing/speaking must explain what to improve and why. AI IELTS scores are approximate, not official.

## 4. AI Intelligence System

AI is a set of specialized modules with shared data access, not a single ChatGPT button.

- Organizer: suggest library, chapter, tags, similar entries, duplicates, moves, structure. No mutation without consent.
- Memory Search: RAG + vector search over personal materials, with source links. No invented memories.
- Thought Connections: related thoughts, recurring themes, contradictions, idea evolution.
- Weekly Reflection: optional weekly report from permitted user data.
- Time Machine: date-based recall of original entries, timezone-aware.
- Smart Reminders: configurable and disableable.

## 5. AI Book Creator

Create a book project with title, description, language, audience, style, and allowed source libraries/materials.

Import DOCX, PDF, TXT, Markdown, photos, images, and library entries. OCR for document photos. Chunk large documents.

AI analyzes themes, duplicates, key ideas, gaps, contradictions, proposes structure and 10–15 chapters, maps sources, and suggests what else to write. Structure comes from user materials, not a generic template.

Writing assistant preserves the author's voice. Originals, AI versions, and history are stored separately.

Preview, cover suggestions, and export to PDF, DOCX, Markdown.

## 6. Timeline and Knowledge Graph

Timeline of thoughts, events, ideas, study achievements, projects, and memories, with date/library/tag filters.

Knowledge graph of libraries, chapters, entries, topics, tags, books, and study materials. Users can open related objects.

## 7. Private Community and Shared Libraries

Libraries stay private unless the owner publishes one.

Access: private, link, public, collaborative. Library rights and content rights are managed separately.

Public libraries: view, search, copy to own library, comments, discussions, suggested edits, follow author. Copies do not grant edit rights on the original. Comments and suggestions do not change the original without author consent.

## 8. Pages, navigation, UX

Main nav: Home, My Libraries, Learning Space, AI Space, Book Creator, Timeline, Knowledge Graph, Community, Settings.

UX: bright, modern, daily-use, responsive, uncluttered, clear navigation, fast entry creation. Light/dark, UZ/RU/EN, drag and drop, quick search, command palette, empty/loading/toast states.

Visual concept, name, logo, and palette must be approved before final UI. MINDORA is not an approved name.

## 9. User stories

The brief defines stories for registration, web capture, voice capture, continuing an old entry, AI search, vocabulary, book creation, library publication, and weekly reflection, each with acceptance criteria.

## 10. Technical architecture

Stack: Next.js + TypeScript, Tailwind + shadcn/ui, FastAPI, PostgreSQL, pgvector, SQLAlchemy 2, Alembic, Pydantic, aiogram 3, Celery or ARQ, Redis, S3-compatible storage, Google OAuth + Email, LLM API, STT, OCR, Vercel + VPS, Docker.

Frontend, Telegram bot, and AI modules do not access PostgreSQL directly. All data operations go through the backend.

Backend is modular: models, schemas, repository, service, router, tests. No giant `main.py`.

## 11. Database

UUID keys, UTC timestamps, owner checks, indexes, JSONB only where structure varies, soft delete where recovery matters.

Core, learning, book, AI, sharing, and notification tables are specified in the brief and refined in `database-erd.md`.

## 12. API

All APIs versioned under `/api/v1/`. REST for core operations. Pydantic schemas, unified errors, pagination, filtering, sorting, auth, permission checks, rate limiting, validation, OpenAPI, tests.

Long AI tasks return `job_id`; status via `GET /api/v1/jobs/{job_id}`.

## 13. Telegram bot

aiogram project with handlers, keyboards, states, API client. Flows for text, voice, photo/document. Account linking through one-time tokens, not username.

## 14. AI modules

Engine, memory/RAG, specialized modules, speech, document processing, safety. RAG pipeline and document pipeline as specified. Guardrails include ownership, no auto-publish, no silent mutation, citations, fact vs assumption, unofficial IELTS scores, selected book sources only, and treating document text as untrusted.

No custom foundation model in v1.

## 15. Privacy and security

Server-side access checks, file security, account security, privacy controls, provider-term review.

## 16. Non-functional requirements

Performance, availability, scalability, security, reliability, backup, full-text + semantic search, responsive UX, UZ/RU/EN, observability, unit + integration + E2E tests. Long jobs use a queue and workers.

## 17. Monetization

Hypothesis: Free for basic libraries/notes/Telegram capture; Pro for expanded AI and learning; Creator for Book Creator and export. Do not artificially limit basic saving of personal thoughts.

## 18. Roadmap

Stages 0–9 from product setup through billing. Web and Telegram baseline belong in the first release. Complex AI can arrive later.

## 19. Cursor tasks

Work in small tasks. Task 0 produces architecture and waits for approval. Tasks 1–18 implement the platform incrementally. Each stage ends with working code, tests, and updated docs.

## 20. Definition of Done

A feature is done only with working backend, connected database, real frontend, access checks, error handling, tests, persistence after restart, mobile check, updated docs, and no fake buttons.

AI features additionally need real provider integration, provider error handling, context access control, answer quality checks, and source links when needed.

## 21. First launch criteria

MVP checks: registration, first library, new entry, edit, version restore, photo, document, Telegram link, voice to text, confirm before save, web sync, privacy, search.

Metrics: signups, libraries, entries per user, Telegram usage, voice saves, WAU, returning users, AI requests, completed reviews, books created.

## 22. Final product decision

Five directions: Capture, Organize, Learn, Remember, Create.

Advantage: the platform becomes a personal knowledge base that understands structure, remembers sources, and helps use accumulated information.

Formula: Capture everything. Understand your knowledge. Build something meaningful.
