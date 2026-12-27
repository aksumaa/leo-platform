import logging

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.exc import OperationalError

from app.api import assistant, auth, books, dashboard, documents, graph, learning, libraries, search, studio, thoughts, voice
from app.core.config import get_settings
from app.core.redis import get_redis

settings = get_settings()
logger = logging.getLogger("leo")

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


@app.on_event("startup")
def on_startup() -> None:
    get_redis()


@app.exception_handler(OperationalError)
def database_unavailable(_request: Request, exc: OperationalError) -> JSONResponse:
    logger.error("Database request failed: %s", type(exc.orig).__name__)
    return JSONResponse(status_code=503, content={"detail": "The database is temporarily unavailable. Try again."})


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
