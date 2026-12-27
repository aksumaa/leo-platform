"""Defaults for common OpenAI-compatible providers."""

from dataclasses import dataclass
from urllib.parse import urlparse

OPENAI_BASE_URL = "https://api.openai.com/v1"
DEFAULT_AI_MODEL = "gpt-4o-mini"
DEFAULT_TRANSCRIPTION_MODEL = "whisper-1"


@dataclass(frozen=True)
class Provider:
    name: str
    base_url: str
    chat_model: str
    transcription_model: str | None


PROVIDERS = {
    "openai": Provider("openai", OPENAI_BASE_URL, DEFAULT_AI_MODEL, DEFAULT_TRANSCRIPTION_MODEL),
    "groq": Provider("groq", "https://api.groq.com/openai/v1", "llama-3.3-70b-versatile", "whisper-large-v3-turbo"),
    "gemini": Provider(
        "gemini", "https://generativelanguage.googleapis.com/v1beta/openai", "gemini-2.5-flash", "gemini-2.5-flash"
    ),
    "openrouter": Provider("openrouter", "https://openrouter.ai/api/v1", "openai/gpt-4o-mini", None),
    "xai": Provider("xai", "https://api.x.ai/v1", "grok-3-mini", None),
    "anthropic": Provider("anthropic", "https://api.anthropic.com/v1", "claude-3-5-haiku-latest", None),
}

KEY_PREFIXES = (
    ("gsk_", "groq"),
    ("AIza", "gemini"),
    ("sk-or-", "openrouter"),
    ("xai-", "xai"),
    ("sk-ant-", "anthropic"),
)

HOSTS = {
    "api.openai.com": "openai",
    "api.groq.com": "groq",
    "generativelanguage.googleapis.com": "gemini",
    "openrouter.ai": "openrouter",
    "api.x.ai": "xai",
    "api.anthropic.com": "anthropic",
}

ALIASES = {"google": "gemini", "grok": "xai"}


def clean_value(value: str) -> str:
    value = (value or "").strip()
    if len(value) >= 2 and value[0] == value[-1] and value[0] in "\"'":
        value = value[1:-1].strip()
    return value


def clean_base_url(value: str) -> str:
    url = clean_value(value).rstrip("/")
    for suffix in ("/chat/completions", "/audio/transcriptions"):
        if url.endswith(suffix):
            url = url[: -len(suffix)]
    return url


def provider_for_key(key: str) -> Provider | None:
    for prefix, name in KEY_PREFIXES:
        if key.startswith(prefix):
            return PROVIDERS[name]
    return None


def provider_for_url(url: str) -> Provider | None:
    name = HOSTS.get((urlparse(url).hostname or "").lower())
    return PROVIDERS[name] if name else None


def provider_for_name(name: str) -> Provider | None:
    name = clean_value(name).lower()
    return PROVIDERS.get(ALIASES.get(name, name))
