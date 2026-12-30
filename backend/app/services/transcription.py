from __future__ import annotations

import base64
import json
import logging
import re
import time
from dataclasses import dataclass
from pathlib import PurePosixPath

import httpx
from fastapi import HTTPException, UploadFile

from app.core.config import get_settings
from app.core.providers import DEFAULT_TRANSCRIPTION_MODEL, GEMINI_NATIVE_URL, provider_label
from app.services.ai import gemini_text, rejection_reason
from app.services.metering import record_transcription

logger = logging.getLogger("leo.transcription")

GEMINI_MIME = {"audio/mpeg": "audio/mp3", "audio/mp4": "audio/m4a"}
GEMINI_LANGUAGES = {"en": "en-US", "ru": "ru-RU", "uz": "uz-UZ"}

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


def _model_id(model: str) -> str:
    return model.strip().lower().rsplit("/", 1)[-1]


def _uses_languages_hint(model: str) -> bool:
    """gpt-transcribe takes languages and rejects the singular language field."""
    name = _model_id(model)
    return name == "gpt-transcribe" or name.startswith("gpt-transcribe-")


def _send(url: str, budget: float, **kwargs) -> httpx.Response:
    try:
        return httpx.post(url, timeout=httpx.Timeout(budget, connect=min(10, budget)), **kwargs)
    except httpx.TimeoutException:
        logger.warning("Transcription provider timed out")
        raise TranscriptionError(504, "provider_timeout", "The transcription provider took too long to respond") from None
    except httpx.HTTPError as exc:
        logger.warning("Transcription provider unreachable: %s", type(exc).__name__)
        raise TranscriptionError(502, "provider_unavailable", "The transcription provider could not be reached") from None


def _post(audio: AudioUpload, fields: dict[str, str | list[str]], budget: float) -> httpx.Response:
    settings = get_settings()
    return _send(
        f"{settings.transcription_url}/audio/transcriptions",
        budget,
        headers={"Authorization": f"Bearer {settings.transcription_key}"},
        data=fields,
        files={"file": (audio.provider_filename, audio.data, audio.content_type)},
    )


def _base64(audio: AudioUpload) -> str:
    return base64.b64encode(audio.data).decode("ascii")


def _post_gemini(audio: AudioUpload, model: str, language: str | None, budget: float) -> httpx.Response:
    """Gemini has no /audio/transcriptions route, so transcribe through generateContent."""
    settings = get_settings()
    mime = GEMINI_MIME.get(audio.content_type, audio.content_type)
    audio_part = {"inlineData": {"mimeType": mime, "data": _base64(audio)}}
    dedicated = "transcribe" in model.lower()
    if dedicated:
        body: dict = {"contents": [{"parts": [audio_part]}]}
        if language:
            code = GEMINI_LANGUAGES.get(language, language)
            body["generationConfig"] = {"audioTranscriptionConfig": {"languageCodes": [code]}}
    else:
        hint = f" The speech is in the language with code '{language}'." if language else ""
        prompt = (
            "Transcribe this audio verbatim in its original language. Do not translate, summarize, or answer it."
            f"{hint} Return JSON with 'text' (the transcript, or an empty string if there is no speech) "
            "and 'language' (the ISO 639-1 code of the spoken language)."
        )
        body = {
            "contents": [{"parts": [{"text": prompt}, audio_part]}],
            "generationConfig": {"responseMimeType": "application/json"},
        }
    response = _send(
        f"{GEMINI_NATIVE_URL}/models/{model.removeprefix('models/')}:generateContent",
        budget,
        headers={"x-goog-api-key": settings.transcription_key},
        json=body,
    )
    if response.status_code >= 400:
        return response
    try:
        data = response.json()
        if dedicated:
            candidates = data.get("candidates") or [{}]
            parts = (candidates[0].get("content") or {}).get("parts") or []
            chunks, detected = [], None
            for part in parts:
                info = part.get("audioTranscription") or {}
                chunk = (info.get("text") or part.get("text") or "").strip()
                if chunk:
                    chunks.append(chunk)
                detected = detected or info.get("languageCode")
            payload = {"text": " ".join(chunks), "language": detected}
        else:
            result = json.loads(gemini_text(data))
            if isinstance(result, list) and result:
                result = result[0]
            payload = {"text": result.get("text", ""), "language": result.get("language")}
    except (ValueError, KeyError, IndexError, TypeError, AttributeError):
        raise TranscriptionError(502, "provider_error", "The transcription provider returned an unexpected response") from None
    return httpx.Response(200, json=payload)


def _post_openrouter(audio: AudioUpload, model: str, language: str | None, budget: float) -> httpx.Response:
    settings = get_settings()
    body: dict = {
        "model": model,
        "input_audio": {"data": _base64(audio), "format": AUDIO_FORMATS[audio.content_type].lstrip(".")},
    }
    if language:
        body["language"] = language
    return _send(
        f"{settings.transcription_url}/audio/transcriptions",
        budget,
        headers={"Authorization": f"Bearer {settings.transcription_key}"},
        json=body,
    )


def _post_vercel(audio: AudioUpload, model: str, language: str | None, budget: float) -> httpx.Response:
    settings = get_settings()
    body: dict = {"audio": _base64(audio), "mediaType": audio.content_type}
    if language and model.startswith("openai/"):
        if _uses_languages_hint(model):
            body["providerOptions"] = {"openai": {"languages": [language]}}
        else:
            body["providerOptions"] = {"openai": {"language": language}}
    response = _send(
        "https://ai-gateway.vercel.sh/v4/ai/transcription-model",
        budget,
        headers={
            "Authorization": f"Bearer {settings.transcription_key}",
            "ai-gateway-protocol-version": "0.0.1",
            "ai-transcription-model-specification-version": "4",
            "ai-model-id": model,
        },
        json=body,
    )
    if response.status_code >= 400:
        return response
    try:
        data = response.json()
        payload = {"text": data.get("text", ""), "language": data.get("language"), "duration": data.get("durationInSeconds")}
    except (ValueError, AttributeError):
        raise TranscriptionError(502, "provider_error", "The transcription provider returned an unexpected response") from None
    return httpx.Response(200, json=payload)


NATIVE_TRANSCRIBERS = {"gemini": _post_gemini, "openrouter": _post_openrouter, "vercel": _post_vercel}


def transcribe(audio: AudioUpload, language: str | None = None) -> Transcript:
    settings = get_settings()
    if not settings.transcription_configured:
        raise TranscriptionError(503, "not_configured", "Speech-to-text is not configured on this server")

    model = settings.transcription_model.strip() or DEFAULT_TRANSCRIPTION_MODEL
    native = NATIVE_TRANSCRIBERS.get(provider_label(settings.transcription_url))
    if native:
        return _parse(native(audio, model, language, max(1.0, settings.transcription_timeout_seconds)), language, model, audio)
    fields: dict[str, str | list[str]] = {
        "model": model,
        "response_format": "verbose_json" if _supports_verbose(model) else "json",
    }
    if language:
        if _uses_languages_hint(model):
            fields["languages[]"] = [language]
        else:
            fields["language"] = language

    budget = max(1.0, settings.transcription_timeout_seconds)
    started = time.monotonic()
    response = _post(audio, fields, budget)
    if language and response.status_code in {400, 422} and "language" in response.text.lower():
        # OpenAI rejects some language hints, such as "uz" on whisper-1. Let the model detect it.
        remaining = budget - (time.monotonic() - started)
        if remaining > 1:
            fields.pop("languages[]", None)
            fields.pop("language", None)
            response = _post(audio, fields, remaining)
    if response.status_code in {400, 422} and fields["response_format"] == "verbose_json":
        remaining = budget - (time.monotonic() - started)
        if remaining > 1:
            fields["response_format"] = "json"
            response = _post(audio, fields, remaining)
    return _parse(response, language, model, audio)


def _parse(response: httpx.Response, language: str | None, model: str = "", audio: AudioUpload | None = None) -> Transcript:
    status = response.status_code
    if status >= 400:
        settings = get_settings()
        reason = rejection_reason(response, settings.transcription_url, settings.transcription_key)
        logger.warning("Transcription provider returned status %s", reason)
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
            raise TranscriptionError(503, "not_configured", f"Speech-to-text is not available on this server ({reason})")
        if status in {400, 415, 422}:
            raise TranscriptionError(422, "audio_rejected", f"The transcription provider could not process this audio ({reason})")
        raise TranscriptionError(502, "provider_error", f"The transcription provider failed ({reason})")

    try:
        payload = response.json()
    except ValueError:
        raise TranscriptionError(502, "provider_error", "The transcription provider returned an unexpected response") from None
    if not isinstance(payload, dict) or not isinstance(payload.get("text", ""), str):
        raise TranscriptionError(502, "provider_error", "The transcription provider returned an unexpected response")

    text = (payload.get("text") or "").strip()
    if audio is not None:
        record_transcription(model, payload, audio.content_type, audio.data, text)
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
