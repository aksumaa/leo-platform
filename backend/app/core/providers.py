"""Defaults for common OpenAI-compatible providers."""

import re
from dataclasses import dataclass
from urllib.parse import urlparse

OPENAI_BASE_URL = "https://api.openai.com/v1"
GEMINI_NATIVE_URL = "https://generativelanguage.googleapis.com/v1beta"
DEFAULT_AI_MODEL = "gpt-6-luna"
DEFAULT_TRANSCRIPTION_MODEL = "gpt-transcribe"
DEFAULT_EMBEDDING_MODEL = "text-embedding-3-small"
# Earlier OpenAI defaults. Env files copied from the old example still carry them.
LEGACY_AI_MODEL = "gpt-4o-mini"
LEGACY_TRANSCRIPTION_MODEL = "whisper-1"
EMBEDDING_MODELS = {
    "openai": DEFAULT_EMBEDDING_MODEL,
    "openrouter": "openai/text-embedding-3-small",
    "vercel": "openai/text-embedding-3-small",
    "gemini": "gemini-embedding-2",
}


@dataclass(frozen=True)
class Provider:
    name: str
    base_url: str
    chat_model: str
    transcription_model: str | None


PROVIDERS = {
    "openai": Provider("openai", OPENAI_BASE_URL, DEFAULT_AI_MODEL, DEFAULT_TRANSCRIPTION_MODEL),
    "groq": Provider("groq", "https://api.groq.com/openai/v1", "openai/gpt-oss-120b", "whisper-large-v3-turbo"),
    "gemini": Provider("gemini", f"{GEMINI_NATIVE_URL}/openai", "gemini-helium", "gemini-transcribe-1"),
    "openrouter": Provider("openrouter", "https://openrouter.ai/api/v1", "openai/gpt-6-luna", "openai/whisper-large-v3"),
    "vercel": Provider("vercel", "https://ai-gateway.vercel.sh/v1", "openai/gpt-6-luna", "openai/gpt-transcribe"),
    "deepseek": Provider("deepseek", "https://api.deepseek.com/v1", "deepseek-chat", None),
    "mistral": Provider("mistral", "https://api.mistral.ai/v1", "mistral-small-latest", "voxtral-mini-latest"),
    "cerebras": Provider("cerebras", "https://api.cerebras.ai/v1", "gpt-oss-120b", None),
    "together": Provider(
        "together", "https://api.together.xyz/v1", "openai/gpt-oss-120b", "openai/whisper-large-v3"
    ),
    "nvidia": Provider("nvidia", "https://integrate.api.nvidia.com/v1", "meta/llama-3.3-70b-instruct", None),
    "huggingface": Provider("huggingface", "https://router.huggingface.co/v1", "openai/gpt-oss-120b", None),
    "xai": Provider("xai", "https://api.x.ai/v1", "grok-3-mini", None),
    "anthropic": Provider("anthropic", "https://api.anthropic.com/v1", "claude-haiku-4-5", None),
}

KEY_PREFIXES = (
    ("gsk_", "groq"),
    ("AIza", "gemini"),
    ("AQ.", "gemini"),
    ("sk-or-", "openrouter"),
    ("vck_", "vercel"),
    ("csk-", "cerebras"),
    ("tgp_", "together"),
    ("nvapi-", "nvidia"),
    ("hf_", "huggingface"),
    ("xai-", "xai"),
    ("sk-ant-", "anthropic"),
)

MODEL_PREFIXES = (
    ("gemini", "gemini"),
    ("deepseek-", "deepseek"),
    ("mistral-", "mistral"),
    ("ministral-", "mistral"),
    ("grok-", "xai"),
    ("claude-", "anthropic"),
)

HOSTS = {urlparse(provider.base_url).hostname: name for name, provider in PROVIDERS.items()}
HOSTS["api.together.ai"] = "together"

ALIASES = {"google": "gemini", "grok": "xai", "ai-gateway": "vercel", "vercel-ai-gateway": "vercel"}


def clean_value(value: str) -> str:
    value = (value or "").strip().strip("\u200b\ufeff")
    if len(value) >= 2 and value[0] == value[-1] and value[0] in "\"'":
        value = value[1:-1].strip()
    return value


def clean_key(value: str) -> str:
    key = clean_value(value)
    key = clean_value(re.sub(r"^[A-Z_]*API_KEY\s*=\s*", "", key))
    return clean_value(re.sub(r"^Bearer\s+", "", key, flags=re.IGNORECASE))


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


def provider_for_model(model: str) -> Provider | None:
    model = model.lower()
    for prefix, name in MODEL_PREFIXES:
        if model.startswith(prefix):
            return PROVIDERS[name]
    return None


def provider_for_url(url: str) -> Provider | None:
    name = HOSTS.get((urlparse(url).hostname or "").lower())
    return PROVIDERS[name] if name else None


def provider_for_name(name: str) -> Provider | None:
    name = clean_value(name).lower()
    return PROVIDERS.get(ALIASES.get(name, name))


def provider_label(url: str) -> str:
    provider = provider_for_url(url)
    return provider.name if provider else "custom"


def key_format(key: str) -> str:
    """Describe the shape of a key without revealing any of it."""
    provider = provider_for_key(key)
    if provider:
        return provider.name
    if key.startswith(("sk-proj-", "sk-svcacct-", "sk-admin-")) or (key.startswith("sk-") and len(key) == 51):
        return "openai"
    if re.fullmatch(r"sk-[0-9a-f]{32}", key):
        return "sk-hex32"
    if key.startswith("sk-"):
        return "sk-other"
    if re.fullmatch(r"[A-Za-z0-9]{32}", key):
        return "alnum32"
    return "unrecognized"
