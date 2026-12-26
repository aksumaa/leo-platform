from fastapi import APIRouter, Depends, File, UploadFile

from app.deps import get_current_user
from app.models import User
from app.services.storage import require_file_uploads, validate_upload
from app.services.transcription import transcribe_audio

router = APIRouter(prefix="/transcriptions", tags=["transcriptions"])


@router.post("")
async def create_transcription(
    file: UploadFile = File(...),
    user: User = Depends(get_current_user),
) -> dict:
    require_file_uploads()
    data = await file.read()
    content_type = validate_upload(file, len(data))
    if not content_type.startswith("audio/"):
        from fastapi import HTTPException

        raise HTTPException(status_code=400, detail="Upload an audio file")
    text = transcribe_audio(file.filename or "voice-note.webm", data, content_type)
    return {"transcript": text, "origin": "provider"}
