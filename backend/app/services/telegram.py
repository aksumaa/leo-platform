"""Minimal Telegram Bot API client. The bot token never appears in logs or errors."""

import hashlib
import hmac
import json
import logging
import time
from urllib.parse import parse_qsl

import httpx

from app.core.config import get_settings

logger = logging.getLogger("leo.telegram")


# httpx logs full request URLs at INFO, and Telegram URLs contain the bot token.
for _name in ("httpx", "httpcore"):
    logging.getLogger(_name).setLevel(logging.WARNING)


class TelegramError(RuntimeError):
    pass


def call(method: str, payload: dict | None = None, *, timeout: float = 15) -> dict | list | bool:
    settings = get_settings()
    if not settings.bot_token:
        raise TelegramError("Telegram is not configured")
    try:
        response = httpx.post(f"{settings.telegram_api_url}/bot{settings.bot_token}/{method}", json=payload or {}, timeout=timeout)
    except httpx.HTTPError as exc:
        raise TelegramError(f"Telegram {method} failed: {type(exc).__name__}") from None
    try:
        body = response.json()
    except ValueError:
        body = {}
    if response.status_code >= 400 or not isinstance(body, dict) or not body.get("ok"):
        raise TelegramError(f"Telegram {method} failed with status {response.status_code}")
    return body.get("result")


def download_file(file_id: str, max_bytes: int) -> bytes:
    settings = get_settings()
    info = call("getFile", {"file_id": file_id})
    path = info.get("file_path") if isinstance(info, dict) else None
    if not path:
        raise TelegramError("Telegram did not return a file path")
    chunks: list[bytes] = []
    size = 0
    try:
        with httpx.stream("GET", f"{settings.telegram_api_url}/file/bot{settings.bot_token}/{path}", timeout=30) as response:
            if response.status_code >= 400:
                raise TelegramError(f"Telegram file download failed with status {response.status_code}")
            for chunk in response.iter_bytes():
                size += len(chunk)
                if size > max_bytes:
                    return b"".join(chunks) + chunk
                chunks.append(chunk)
    except httpx.HTTPError as exc:
        raise TelegramError(f"Telegram file download failed: {type(exc).__name__}") from None
    return b"".join(chunks)


_usernames: dict[str, str] = {}


def bot_username() -> str:
    settings = get_settings()
    if settings.telegram_bot_username:
        return settings.telegram_bot_username
    cached = _usernames.get(settings.bot_token)
    if cached:
        return cached
    me = call("getMe", timeout=10)
    username = me.get("username") if isinstance(me, dict) else None
    if not username:
        raise TelegramError("Telegram did not return a bot username")
    _usernames[settings.bot_token] = username
    return username


def app_url(path: str = "") -> str:
    return get_settings().app_public_url.strip().rstrip("/") + path


def register_webhook() -> None:
    from app.services.telegram_text import COMMANDS

    settings = get_settings()
    url = app_url(f"{settings.api_prefix}/telegram/webhook")
    if not url.startswith("https://"):
        raise TelegramError("APP_PUBLIC_URL must be an https URL")
    call(
        "setWebhook",
        {
            "url": url,
            "secret_token": settings.telegram_webhook_secret,
            "allowed_updates": ["message", "callback_query"],
        },
    )
    for language, commands in COMMANDS.items():
        payload: dict = {"commands": [{"command": name, "description": text} for name, text in commands]}
        if language != "en":
            payload["language_code"] = language
        call("setMyCommands", payload)


def verify_init_data(init_data: str, bot_token: str, *, max_age_seconds: int = 86400) -> dict:
    """Verify Telegram Mini App initData signature and freshness, returning the parsed user dict."""
    if not bot_token or not init_data:
        raise ValueError("Missing Telegram initData")
    pairs = parse_qsl(init_data, keep_blank_values=True)
    if not pairs:
        raise ValueError("Empty Telegram initData")

    received_hash = ""
    data_pairs: list[tuple[str, str]] = []
    values: dict[str, str] = {}
    for key, value in pairs:
        if key == "hash":
            received_hash = value
        else:
            data_pairs.append((key, value))
            values[key] = value

    if not received_hash:
        raise ValueError("Missing initData hash")

    check_string = "\n".join(f"{key}={value}" for key, value in sorted(data_pairs, key=lambda item: item[0]))
    secret_key = hmac.new(b"WebAppData", bot_token.encode("utf-8"), hashlib.sha256).digest()
    expected_hash = hmac.new(secret_key, check_string.encode("utf-8"), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected_hash, received_hash.lower()):
        raise ValueError("Invalid initData signature")

    try:
        auth_date = int(values.get("auth_date", ""))
    except ValueError as exc:
        raise ValueError("Invalid auth_date") from exc
    now = int(time.time())
    if auth_date > now + 60 or now - auth_date > max_age_seconds:
        raise ValueError("Expired initData")

    raw_user = values.get("user")
    if not raw_user:
        raise ValueError("Missing user in initData")
    try:
        tg_user = json.loads(raw_user)
    except ValueError as exc:
        raise ValueError("Invalid user JSON in initData") from exc
    if not isinstance(tg_user, dict):
        raise ValueError("Invalid user payload")
    tg_id = tg_user.get("id")
    if not isinstance(tg_id, int) or isinstance(tg_id, bool) or tg_id <= 0:
        raise ValueError("Invalid Telegram user id")
    return tg_user
