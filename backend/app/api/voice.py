from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Depends, File, Form, UploadFile
from sqlalchemy import func, text
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_db
from app.deps import get_current_user
from app.models import TranscriptionUsage, User
from app.services.transcription import (
    AUDIO_FORMATS,
    SUPPORTED_LANGUAGES,
    TranscriptionError,
    read_audio,
    transcribe,
)

router = APIRouter(prefix="/transcriptions", tags=["transcriptions"])


def _reserve_quota(db: Session, user: User) -> None:
    settings = get_settings()
    limit = settings.transcription_rate_limit
    window = max(1, settings.transcription_rate_window_seconds)
    if limit <= 0:
        return
    now = datetime.now(UTC)
    cutoff = now - timedelta(seconds=window)
    # Serialize quota checks for one user across instances.
    db.execute(text("SELECT pg_advisory_xact_lock(hashtextextended(:key, 0))"), {"key": f"transcription:{user.id}"})
    db.query(TranscriptionUsage).filter(
        TranscriptionUsage.user_id == user.id, TranscriptionUsage.created_at < cutoff
    ).delete(synchronize_session=False)
    used, oldest = (
        db.query(func.count(TranscriptionUsage.id), func.min(TranscriptionUsage.created_at))
        .filter(TranscriptionUsage.user_id == user.id)
        .one()
    )
    if used >= limit:
        db.commit()
        retry_after = max(1, int((oldest + timedelta(seconds=window) - now).total_seconds()) + 1)
        raise TranscriptionError(
            429, "rate_limited", "Too many transcription requests. Try again later.", {"Retry-After": str(retry_after)}
        )
    db.add(TranscriptionUsage(user_id=user.id, created_at=now))
    db.commit()


@router.get("/config")
def transcription_config(user: User = Depends(get_current_user)) -> dict:
    settings = get_settings()
    return {
        "configured": settings.transcription_configured,
        "max_bytes": settings.transcription_limit_bytes,
        "formats": [extension.lstrip(".") for extension in AUDIO_FORMATS.values()],
        "languages": list(SUPPORTED_LANGUAGES),
        "audio_storage_enabled": settings.audio_storage_enabled,
    }


@router.post("")
def create_transcription(
    file: UploadFile = File(...),
    language: str = Form(default="auto"),
    consent: bool = Form(default=False),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    try:
        if not consent:
            raise TranscriptionError(400, "consent_required", "Confirm that this audio may be sent for transcription")
        requested = language.strip().lower() or "auto"
        if requested != "auto" and requested not in SUPPORTED_LANGUAGES:
            raise TranscriptionError(422, "unsupported_language", "Choose English, Russian, Uzbek, or auto-detect")
        if not get_settings().transcription_configured:
            raise TranscriptionError(503, "not_configured", "Speech-to-text is not configured on this server")
        audio = read_audio(file)
    finally:
        file.file.close()

    _reserve_quota(db, user)
    # Release the database connection while the provider works.
    db.close()
    result = transcribe(audio, None if requested == "auto" else requested)
    return {
        "transcript": result.text,
        "language": result.language,
        "duration": result.duration,
        "origin": "provider",
        "audio_stored": False,
    }
