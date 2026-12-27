from __future__ import annotations

import logging
import re
import time
from dataclasses import dataclass
from pathlib import PurePosixPath

import httpx
from fastapi import HTTPException, UploadFile

from app.core.config import get_settings

logger = logging.getLogger("leo.transcription")

SUPPORTED_LANGUAGES = ("en", "ru", "uz")

# Canonical content type -> extension sent to the provider.
AUDIO_FORMATS = {
    "audio/mpeg": ".mp3",
    "audio/wav": ".wav",
    "audio/mp4": ".m4a",
    "audio/webm": ".webm",
    "audio/ogg": ".ogg",
}

MIME_ALIASES = {
    "audio/mpeg": "audio/mpeg",
    "audio/mp3": "audio/mpeg",
    "audio/mpeg3": "audio/mpeg",
    "audio/x-mpeg-3": "audio/mpeg",
    "audio/wav": "audio/wav",
    "audio/x-wav": "audio/wav",
    "audio/wave": "audio/wav",
    "audio/vnd.wave": "audio/wav",
    "audio/mp4": "audio/mp4",
    "audio/m4a": "audio/mp4",
    "audio/x-m4a": "audio/mp4",
    "audio/webm": "audio/webm",
    "video/webm": "audio/webm",
    "audio/ogg": "audio/ogg",
    "audio/opus": "audio/ogg",
    "application/ogg": "audio/ogg",
}

EXTENSIONS = {
    ".mp3": "audio/mpeg",
    ".wav": "audio/wav",
    ".m4a": "audio/mp4",
    ".mp4": "audio/mp4",
    ".webm": "audio/webm",
    ".ogg": "audio/ogg",
    ".oga": "audio/ogg",
    ".opus": "audio/ogg",
}

GENERIC_TYPES = {"", "application/octet-stream", "binary/octet-stream"}

LANGUAGE_NAMES = {
    "english": "en",
    "russian": "ru",
    "uzbek": "uz",
}


class TranscriptionError(HTTPException):
    def __init__(self, status_code: int, code: str, detail: str, headers: dict[str, str] | None = None) -> None:
        super().__init__(status_code=status_code, detail=detail, headers=headers)
        self.code = code


@dataclass(frozen=True)
class AudioUpload:
    filename: str
    content_type: str
    data: bytes

    @property
    def provider_filename(self) -> str:
        return f"audio{AUDIO_FORMATS[self.content_type]}"


@dataclass(frozen=True)
class Transcript:
    text: str
    language: str | None
    duration: float | None


def safe_filename(name: str | None, fallback: str = "voice-note") -> str:
    base = PurePosixPath((name or "").replace("\\", "/")).name
    cleaned = re.sub(r'[\x00-\x1f\x7f"<>]', "", base).strip().strip(".")
    return cleaned[:300] or fallback


def sniff_audio(data: bytes) -> str | None:
    head = data[:16]
    if head[:4] == b"RIFF" and head[8:12] == b"WAVE":
        return "audio/wav"
    if head[:4] == b"\x1a\x45\xdf\xa3":
        return "audio/webm"
    if head[:4] == b"OggS":
        return "audio/ogg"
    if head[4:8] == b"ftyp":
        return "audio/mp4"
    if head[:3] == b"ID3":
        return "audio/mpeg"
    if len(head) >= 2 and head[0] == 0xFF and (head[1] & 0xE0) == 0xE0 and (head[1] & 0x06) != 0:
        return "audio/mpeg"
    return None


def read_audio(file: UploadFile) -> AudioUpload:
    """Read and validate an uploaded audio file, then release its temporary file."""
    limit = get_settings().transcription_limit_bytes
    try:
        declared = (file.content_type or "").split(";")[0].strip().lower()
        filename = safe_filename(file.filename)
        extension = PurePosixPath(filename).suffix.lower()
        expected = MIME_ALIASES.get(declared)
        if expected is None and declared in GENERIC_TYPES:
            expected = EXTENSIONS.get(extension)
        if expected is None:
            raise TranscriptionError(415, "unsupported_format", "Upload an MP3, WAV, M4A, WebM, or OGG audio file")

        data = file.file.read(limit + 1)
        if not data:
            raise TranscriptionError(400, "empty_audio", "The audio file is empty")
        if len(data) > limit:
            raise TranscriptionError(413, "file_too_large", f"Audio must be {limit // (1024 * 1024)} MB or smaller")
        actual = sniff_audio(data)
        if actual is None or actual != expected:
            raise TranscriptionError(415, "unsupported_format", "The file content does not match a supported audio format")
        return AudioUpload(filename=filename, content_type=actual, data=data)
    finally:
        file.file.close()


def normalize_language(value: object) -> str | None:
    if not isinstance(value, str):
        return None
    language = value.strip().lower()
    if language in LANGUAGE_NAMES:
        return LANGUAGE_NAMES[language]
    if re.fullmatch(r"[a-z]{2,3}(-[a-z0-9]{2,8})?", language):
        return language[:16]
    return None


def _supports_verbose(model: str) -> bool:
    return "whisper" in model.lower()


def _post(audio: AudioUpload, fields: dict[str, str], budget: float) -> httpx.Response:
    settings = get_settings()
    timeout = httpx.Timeout(budget, connect=min(10, budget))
    try:
        return httpx.post(
            f"{settings.transcription_url}/audio/transcriptions",
            headers={"Authorization": f"Bearer {settings.transcription_key}"},
            data=fields,
            files={"file": (audio.provider_filename, audio.data, audio.content_type)},
            timeout=timeout,
        )
    except httpx.TimeoutException:
        logger.warning("Transcription provider timed out")
        raise TranscriptionError(504, "provider_timeout", "The transcription provider took too long to respond") from None
    except httpx.HTTPError as exc:
        logger.warning("Transcription provider unreachable: %s", type(exc).__name__)
        raise TranscriptionError(502, "provider_unavailable", "The transcription provider could not be reached") from None


def transcribe(audio: AudioUpload, language: str | None = None) -> Transcript:
    settings = get_settings()
    if not settings.transcription_configured:
        raise TranscriptionError(503, "not_configured", "Speech-to-text is not configured on this server")

    model = settings.transcription_model.strip() or "whisper-1"
    fields = {"model": model, "response_format": "verbose_json" if _supports_verbose(model) else "json"}
    if language:
        fields["language"] = language

    budget = max(1.0, settings.transcription_timeout_seconds)
    started = time.monotonic()
    response = _post(audio, fields, budget)
    if response.status_code in {400, 422} and fields["response_format"] == "verbose_json":
        remaining = budget - (time.monotonic() - started)
        if remaining > 1:
            fields["response_format"] = "json"
            response = _post(audio, fields, remaining)

    status = response.status_code
    if status >= 400:
        logger.warning("Transcription provider returned status %s", status)
        if status == 429:
            retry_after = response.headers.get("retry-after", "60")
            if not retry_after.isdigit():
                retry_after = "60"
            raise TranscriptionError(
                429, "rate_limited", "The transcription provider is rate limiting requests", {"Retry-After": retry_after}
            )
        if status == 413:
            raise TranscriptionError(413, "file_too_large", "The audio file is too large for the transcription provider")
        if status in {401, 403}:
            raise TranscriptionError(503, "not_configured", "Speech-to-text is not available on this server")
        if status in {400, 415, 422}:
            raise TranscriptionError(422, "audio_rejected", "The transcription provider could not process this audio")
        raise TranscriptionError(502, "provider_error", "The transcription provider failed")

    try:
        payload = response.json()
    except ValueError:
        raise TranscriptionError(502, "provider_error", "The transcription provider returned an unexpected response") from None
    if not isinstance(payload, dict) or not isinstance(payload.get("text", ""), str):
        raise TranscriptionError(502, "provider_error", "The transcription provider returned an unexpected response")

    text = (payload.get("text") or "").strip()
    if not text:
        raise TranscriptionError(422, "empty_result", "No speech was found in this audio")

    detected = normalize_language(payload.get("language"))
    if detected is None and isinstance(payload.get("languages"), list) and payload["languages"]:
        first = payload["languages"][0]
        detected = normalize_language(first.get("code") if isinstance(first, dict) else first)
    duration = payload.get("duration")
    return Transcript(
        text=text,
        language=detected or language,
        duration=float(duration) if isinstance(duration, (int, float)) and not isinstance(duration, bool) else None,
    )
