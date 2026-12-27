from fastapi import APIRouter, Depends, File, Form, UploadFile
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_db
from app.deps import get_current_user
from app.models import User
from app.services.transcription import (
    AUDIO_FORMATS,
    SUPPORTED_LANGUAGES,
    TranscriptionError,
    read_audio,
    transcribe,
)
from app.services.usage import TRANSCRIPTION, release_usage, reserve_usage

router = APIRouter(prefix="/transcriptions", tags=["transcriptions"])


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

    usage_id = reserve_usage(db, user.id, TRANSCRIPTION)
    # Release the database connection while the provider works.
    db.close()
    try:
        result = transcribe(audio, None if requested == "auto" else requested)
    except TranscriptionError as exc:
        if exc.code != "empty_result":
            release_usage(db, usage_id)
        raise
    return {
        "transcript": result.text,
        "language": result.language,
        "duration": result.duration,
        "origin": "provider",
        "audio_stored": False,
    }
