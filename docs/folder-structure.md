# Folder structure

This is the approved-target monorepo. Task 1 creates the skeleton only.

```text
LEO/
├── frontend/
│   ├── app/
│   │   ├── (public)/
│   │   ├── (auth)/
│   │   ├── (app)/
│   │   └── api/                 # Next.js route handlers only if needed as BFF cookies
│   ├── components/
│   ├── features/
│   ├── lib/
│   ├── locales/
│   │   ├── uz/
│   │   ├── ru/
│   │   └── en/
│   ├── styles/
│   ├── tests/
│   ├── package.json
│   └── Dockerfile
│
├── backend/
│   ├── app/
│   │   ├── main.py
│   │   ├── core/
│   │   │   ├── config.py
│   │   │   ├── security.py
│   │   │   ├── database.py
│   │   │   ├── permissions.py
│   │   │   └── errors.py
│   │   ├── modules/
│   │   │   ├── auth/
│   │   │   ├── users/
│   │   │   ├── libraries/
│   │   │   ├── chapters/
│   │   │   ├── entries/
│   │   │   ├── attachments/
│   │   │   ├── tags/
│   │   │   ├── search/
│   │   │   ├── learning/
│   │   │   ├── vocabulary/
│   │   │   ├── speaking/
│   │   │   ├── writing/
│   │   │   ├── reminders/
│   │   │   ├── timeline/
│   │   │   ├── sharing/
│   │   │   ├── community/
│   │   │   ├── books/
│   │   │   ├── jobs/
│   │   │   └── ai/
│   │   ├── integrations/
│   │   │   ├── llm/
│   │   │   ├── speech/
│   │   │   ├── ocr/
│   │   │   └── storage/
│   │   ├── workers/
│   │   └── tests/
│   ├── alembic/
│   ├── alembic.ini
│   ├── Dockerfile
│   ├── pyproject.toml
│   └── README.md
│
├── telegram_bot/
│   ├── bot/
│   │   ├── main.py
│   │   ├── config.py
│   │   ├── handlers/
│   │   ├── keyboards/
│   │   ├── states/
│   │   ├── services/
│   │   │   ├── api_client.py
│   │   │   ├── speech_service.py
│   │   │   └── file_service.py
│   │   ├── middlewares/
│   │   └── utils/
│   ├── tests/
│   ├── Dockerfile
│   └── pyproject.toml
│
├── infrastructure/
│   ├── docker-compose.yml
│   ├── docker-compose.prod.yml
│   ├── postgres/
│   │   └── init-pgvector.sql
│   ├── minio/
│   └── nginx/
│
├── docs/
│   ├── PRD.md
│   ├── architecture.md
│   ├── folder-structure.md
│   ├── database-erd.md
│   ├── api-plan.md
│   ├── security-plan.md
│   ├── implementation-milestones.md
│   └── open-decisions.md
│
├── .env.example
├── .gitignore
└── README.md
```

## Module file contract

Every backend module starts with the same shape:

```text
modules/entries/
├── __init__.py
├── models.py
├── schemas.py
├── repository.py
├── service.py
├── router.py
└── tests/
    ├── test_entries_api.py
    └── test_entries_permissions.py
```

## Boundary rules

- `frontend` may import only its own code and generated/typed API helpers.
- `telegram_bot` may call FastAPI and Telegram APIs. It has no SQLAlchemy models.
- `backend/app/integrations` wraps vendors. Domain modules depend on interfaces, not vendor SDKs.
- `backend/app/workers` executes jobs. It uses services, not routers.
- Secrets live in environment variables, never in source.

## Task 1 subset

Task 1 creates the folders, Docker Compose, health checks, env example, and empty app shells. It does not create business tables or product screens.
