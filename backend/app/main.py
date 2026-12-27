import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api import assistant, auth, books, dashboard, documents, graph, learning, libraries, search, studio, thoughts, voice
from app.core.config import get_settings
from app.core.database import ensure_extensions
from app.core.migrate import run_migrations
from app.core.redis import get_redis

settings = get_settings()

app = FastAPI(
    title="LEO API",
    version="0.3.0",
    description="Personal knowledge and learning backend for LEO.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

prefix = settings.api_prefix
app.include_router(auth.router, prefix=prefix)
app.include_router(thoughts.router, prefix=prefix)
app.include_router(libraries.router, prefix=prefix)
app.include_router(books.router, prefix=prefix)
app.include_router(documents.router, prefix=prefix)
app.include_router(learning.router, prefix=prefix)
app.include_router(search.router, prefix=prefix)
app.include_router(dashboard.router, prefix=prefix)
app.include_router(assistant.router, prefix=prefix)
app.include_router(studio.router, prefix=prefix)
app.include_router(graph.router, prefix=prefix)
app.include_router(voice.router, prefix=prefix)

# Architecture alias kept for the earlier /api/v1 plan.
app.include_router(auth.router, prefix="/api/v1")
app.include_router(thoughts.router, prefix="/api/v1")
app.include_router(libraries.router, prefix="/api/v1")
app.include_router(books.router, prefix="/api/v1")
app.include_router(documents.router, prefix="/api/v1")
app.include_router(learning.router, prefix="/api/v1")
app.include_router(search.router, prefix="/api/v1")
app.include_router(dashboard.router, prefix="/api/v1")
app.include_router(assistant.router, prefix="/api/v1")
app.include_router(studio.router, prefix="/api/v1")
app.include_router(graph.router, prefix="/api/v1")
app.include_router(voice.router, prefix="/api/v1")


def _should_run_migrations() -> bool:
    flag = os.getenv("RUN_MIGRATIONS", "").strip().lower()
    if flag in {"0", "false", "no"}:
        return False
    if flag in {"1", "true", "yes"}:
        return True
    return bool(os.getenv("VERCEL"))


@app.on_event("startup")
def on_startup() -> None:
    if _should_run_migrations():
        run_migrations()
    ensure_extensions()
    get_redis()


@app.get("/api/health")
def health() -> dict:
    return {
        "status": "ok",
        "redis": get_redis() is not None,
        "google_oauth_configured": settings.google_oauth_configured,
        "ai_configured": settings.ai_configured,
        "transcription_configured": settings.transcription_configured,
        "file_uploads_enabled": settings.file_uploads_enabled,
    }
