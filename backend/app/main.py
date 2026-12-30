import logging

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.exc import OperationalError

from app.api import admin, assistant, auth, books, coins, dashboard, documents, graph, learning, libraries, search, sharing, studio, telegram, telegram_webapp, thoughts, voice
from app.api.telegram_webapp import TelegramWebAppError
from app.core.config import get_settings
from app.api import account
from app.api import monitoring as monitoring_api
from app.services import monitoring
from app.core.redis import get_redis
from app.services.admin_auth import AdminError
from app.services.metering import MeteringMiddleware
from app.services.transcription import TranscriptionError

settings = get_settings()
logger = logging.getLogger("leo")

app = FastAPI(
    title="LEO API",
    version="0.3.0",
    description="Personal knowledge and learning backend for LEO.",
)

VOICE_UPLOAD_PATHS = ("/transcriptions", "/thoughts/voice")
MULTIPART_OVERHEAD_BYTES = 512 * 1024


class VoiceUploadLimit:
    """Reject oversized audio uploads before the multipart body is read."""

    def __init__(self, app) -> None:
        self.app = app

    async def __call__(self, scope, receive, send) -> None:
        if scope["type"] == "http" and scope["method"] == "POST" and scope["path"].rstrip("/").endswith(VOICE_UPLOAD_PATHS):
            length = dict(scope["headers"]).get(b"content-length", b"")
            limit = get_settings().transcription_limit_bytes
            if length.isdigit() and int(length) > limit + MULTIPART_OVERHEAD_BYTES:
                response = JSONResponse(
                    status_code=413,
                    content={"detail": f"Audio must be {limit // (1024 * 1024)} MB or smaller", "code": "file_too_large"},
                )
                await response(scope, receive, send)
                return
        await self.app(scope, receive, send)


monitoring.install()
app.add_middleware(monitoring.ErrorMiddleware)
app.add_middleware(MeteringMiddleware)
app.add_middleware(VoiceUploadLimit)


app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Retry-After"],
)

prefix = settings.api_prefix
app.include_router(auth.router, prefix=prefix)
app.include_router(account.router, prefix=prefix)
app.include_router(thoughts.router, prefix=prefix)
app.include_router(libraries.router, prefix=prefix)
app.include_router(sharing.router, prefix=prefix)
app.include_router(books.router, prefix=prefix)
app.include_router(documents.router, prefix=prefix)
app.include_router(learning.router, prefix=prefix)
app.include_router(search.router, prefix=prefix)
app.include_router(dashboard.router, prefix=prefix)
app.include_router(assistant.router, prefix=prefix)
app.include_router(studio.router, prefix=prefix)
app.include_router(graph.router, prefix=prefix)
app.include_router(voice.router, prefix=prefix)
app.include_router(telegram.router, prefix=prefix)
app.include_router(telegram_webapp.router, prefix=prefix)
app.include_router(admin.router, prefix=prefix)
app.include_router(coins.router, prefix=prefix)
app.include_router(monitoring_api.router, prefix=prefix)

# Architecture alias kept for the earlier /api/v1 plan.
app.include_router(auth.router, prefix="/api/v1")
app.include_router(account.router, prefix="/api/v1")
app.include_router(thoughts.router, prefix="/api/v1")
app.include_router(libraries.router, prefix="/api/v1")
app.include_router(sharing.router, prefix="/api/v1")
app.include_router(books.router, prefix="/api/v1")
app.include_router(documents.router, prefix="/api/v1")
app.include_router(learning.router, prefix="/api/v1")
app.include_router(search.router, prefix="/api/v1")
app.include_router(dashboard.router, prefix="/api/v1")
app.include_router(assistant.router, prefix="/api/v1")
app.include_router(studio.router, prefix="/api/v1")
app.include_router(graph.router, prefix="/api/v1")
app.include_router(voice.router, prefix="/api/v1")
app.include_router(admin.router, prefix="/api/v1")
app.include_router(coins.router, prefix="/api/v1")


@app.on_event("startup")
def on_startup() -> None:
    get_redis()


@app.exception_handler(OperationalError)
def database_unavailable(_request: Request, exc: OperationalError) -> JSONResponse:
    logger.error("Database request failed: %s", type(exc.orig).__name__)
    return JSONResponse(status_code=503, content={"detail": "The database is temporarily unavailable. Try again."})


@app.exception_handler(AdminError)
def admin_error(_request: Request, exc: AdminError) -> JSONResponse:
    return JSONResponse(status_code=exc.status_code, content={"detail": exc.detail, "code": exc.code})


@app.exception_handler(TelegramWebAppError)
def telegram_webapp_error(_request: Request, exc: TelegramWebAppError) -> JSONResponse:
    return JSONResponse(status_code=exc.status_code, content={"detail": exc.detail, "code": exc.code})


@app.exception_handler(TranscriptionError)
def transcription_error(request: Request, exc: TranscriptionError) -> JSONResponse:
    if exc.status_code >= 500 and exc.code != "not_configured":
        request.scope["leo_error"] = exc.code
    return JSONResponse(status_code=exc.status_code, content={"detail": exc.detail, "code": exc.code}, headers=exc.headers)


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
