from __future__ import annotations

import httpx
from fastapi import HTTPException, status

from app.core.config import get_settings


def transcribe_audio(filename: str, data: bytes, content_type: str) -> str:
    settings = get_settings()
    api_key = settings.transcription_api_key or settings.ai_api_key
    if not api_key:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Speech-to-text is not configured. Add TRANSCRIPTION_API_KEY or AI_API_KEY, or use browser transcription.",
        )
    base = (settings.transcription_base_url or settings.ai_base_url).rstrip("/")
    response = httpx.post(
        f"{base}/audio/transcriptions",
        headers={"Authorization": f"Bearer {api_key}"},
        data={"model": settings.transcription_model},
        files={"file": (filename, data, content_type)},
        timeout=90,
    )
    if response.status_code >= 400:
        raise HTTPException(status_code=502, detail="The transcription provider rejected the audio")
    payload = response.json()
    text = (payload.get("text") or "").strip()
    if not text:
        raise HTTPException(status_code=502, detail="The transcription provider returned an empty transcript")
    return text
