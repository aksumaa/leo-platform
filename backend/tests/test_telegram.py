from app.services.usage import PLAN_LIMITS
import hashlib
import hmac
import itertools
import json
import logging
import random
import time
import uuid
from datetime import UTC, datetime, timedelta
from urllib.parse import urlencode

import httpx
import pytest

from app.api import telegram as telegram_api
from app.core import migrate
from app.core.config import Settings, get_settings
from app.models import TelegramChat, TelegramLinkCode, Thought, User
from app.services import telegram
from app.services.telegram_text import TEXTS
from app.services.transcription import Transcript

SECRET = "test-webhook-secret"
TOKEN = "123456:test-bot-token"
update_ids = itertools.count(random.randint(1, 10**9))


@pytest.fixture
def bot(monkeypatch, client, tmp_path):
    settings = get_settings()
    monkeypatch.setattr(settings, "bot_token", TOKEN)
    monkeypatch.setattr(settings, "telegram_webhook_secret", SECRET)
    monkeypatch.setattr(settings, "telegram_bot_username", "")
    monkeypatch.setattr(settings, "app_public_url", "https://leo.example.test")
    monkeypatch.setattr(settings, "ai_api_key", "test-ai-key")
    monkeypatch.setattr(settings, "ai_provider", "openai-compatible")
    monkeypatch.setattr(settings, "ai_base_url", "https://ai.example.test/v1")
    monkeypatch.setattr(settings, "transcription_api_key", "")
    monkeypatch.setattr(settings, "transcription_base_url", "")
    monkeypatch.setattr(settings, "embedding_provider", "local")
    monkeypatch.setattr(settings, "storage_backend", "local")
    monkeypatch.setattr(settings, "storage_dir", str(tmp_path))
    monkeypatch.setattr(telegram, "_usernames", {})

    calls = []
    prompts = []
    state = {"answer": "Found it [1]."}

    def fake_call(method, payload=None, **kwargs):
        calls.append((method, payload or {}))
        if method == "getMe":
            return {"username": "leo_test_bot"}
        return True

    def fake_complete(messages, **kwargs):
        prompts.append(messages[0]["content"])
        return state["answer"]

    monkeypatch.setattr(telegram, "call", fake_call)
    monkeypatch.setattr(telegram, "download_file", lambda file_id, limit: b"OggS" + b"\x00" * 32)
    monkeypatch.setattr(telegram_api, "complete", fake_complete)
    monkeypatch.setattr(telegram_api, "transcribe", lambda audio, language=None: Transcript("Voice words", "en", 2.0))

    class Bot:
        def __init__(self):
            self.calls = calls
            self.prompts = prompts
            self.state = state
            self.settings = settings

        def post(self, payload, secret=SECRET):
            headers = {"X-Telegram-Bot-Api-Secret-Token": secret} if secret is not None else {}
            return client.post("/api/telegram/webhook", json=payload, headers=headers)

        def sender(self, chat, language="en"):
            return {"id": chat, "is_bot": False, "first_name": "Aziz", "language_code": language}

        def update(self, chat, language="en", chat_type="private", **content):
            return {
                "update_id": next(update_ids),
                "message": {"message_id": 1, "from": self.sender(chat, language), "chat": {"id": chat, "type": chat_type}, **content},
            }

        def messages(self, start=0):
            return [payload for method, payload in calls[start:] if method == "sendMessage"]

        def send(self, chat, text=None, language="en", **content):
            if text is not None:
                content["text"] = text
            start = len(calls)
            assert self.post(self.update(chat, language, **content)).status_code == 200
            return self.messages(start)

        def press(self, chat, data, language="en"):
            start = len(calls)
            payload = {
                "update_id": next(update_ids),
                "callback_query": {
                    "id": "cb",
                    "from": self.sender(chat, language),
                    "message": {"message_id": 1, "chat": {"id": chat, "type": "private"}},
                    "data": data,
                },
            }
            assert self.post(payload).status_code == 200
            return self.messages(start)

        def link_code(self, headers):
            response = client.post("/api/telegram/link", headers=headers)
            assert response.status_code == 200, response.text
            url = response.json()["url"]
            assert url.startswith("https://t.me/leo_test_bot?start=")
            return url.split("start=")[1]

        def link(self, headers):
            chat = random.randint(10**8, 10**12)
            replies = self.send(chat, f"/start {self.link_code(headers)}")
            assert replies[-1]["text"] == TEXTS["en"]["linked"]
            return chat

    return Bot()


def account(client):
    email = f"tg-{uuid.uuid4().hex[:8]}@example.com"
    response = client.post("/api/auth/register", json={"email": email, "password": "password123", "full_name": "Tg"})
    return {"Authorization": f"Bearer {response.json()['access_token']}"}, email


def notes(client, headers):
    return client.get("/api/thoughts", headers=headers).json()["items"]


def texts(replies):
    return "\n".join(reply["text"] for reply in replies)


def test_site_works_without_telegram(client, auth_headers, monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "bot_token", "")
    monkeypatch.setattr(settings, "telegram_webhook_secret", "")
    assert client.get("/api/health").status_code == 200
    assert client.post("/api/telegram/webhook", json={"update_id": 1}).status_code == 503
    assert client.get("/api/telegram/status", headers=auth_headers).json() == {"configured": False, "connected": False}
    assert client.post("/api/telegram/link", headers=auth_headers).status_code == 503


def test_invalid_secret_setting_disables_bot():
    settings = Settings(_env_file=None, jwt_secret="test-secret-value", bot_token=TOKEN, telegram_webhook_secret="bad secret!")
    assert settings.telegram_configured is False


def test_webhook_requires_secret(bot):
    payload = bot.update(42, text="/start")
    assert bot.post(payload, secret=None).status_code == 403
    assert bot.post(payload, secret="wrong").status_code == 403
    assert bot.calls == []


def test_start_message_and_buttons(bot):
    chat = random.randint(10**8, 10**12)
    replies = bot.send(chat, "/start", language="uz")
    assert replies[0]["text"] == (
        "Salom, Aziz! 👋\n"
        "LEO'ga xush kelibsiz. Fikr va bilimlaringizni saqlang, keyin so'rab toping.\n"
        "📱 LEO'ni ochish: asosiy ilova\n"
        "🧠 AI yordamchi: yozganlaringizdan javob topadi\n"
        "🎙 Ovozli xabar: matnga aylantirib saqlaydi\n"
        "📩 Yordam / ⚙️ Sozlamalar"
    )
    buttons = [button for row in replies[0]["reply_markup"]["inline_keyboard"] for button in row]
    assert buttons[0]["web_app"] == {"url": "https://leo.example.test"}
    assert [button["text"] for button in buttons[1:]] == ["AI yordamchi", "Yordam", "Sozlamalar"]
    assert "/settings" in replies[1]["text"]
    assert bot.send(chat, "/start", language="ru")[0]["text"].startswith("Привет, Aziz!")
    assert bot.send(chat, "/start", language="en")[0]["text"].startswith("Hi, Aziz!")


def test_settings_language_is_saved(bot, db):
    chat = random.randint(10**8, 10**12)
    menu = bot.send(chat, "/settings")[0]["reply_markup"]["inline_keyboard"][0]
    assert [button["callback_data"] for button in menu] == ["lang:uz", "lang:ru", "lang:en"]
    assert bot.press(chat, "lang:ru")[0]["text"] == TEXTS["ru"]["language_saved"]
    assert db.get(TelegramChat, chat).language == "ru"
    assert bot.send(chat, "/help", language="en")[0]["text"] == TEXTS["ru"]["help"]
    assert bot.press(chat, "help")[0]["text"] == TEXTS["ru"]["help"]


def test_unlinked_chat_gets_link_instructions(bot, db):
    chat = random.randint(10**8, 10**12)
    before = db.query(Thought).count()
    for replies in (
        bot.send(chat, "save this"),
        bot.send(chat, "/ask what is this"),
        bot.press(chat, "ask"),
        bot.send(chat, voice={"file_id": "f", "file_size": 10}),
    ):
        assert len(replies) == 1
        assert replies[0]["text"].startswith("Connect your LEO account first.")
    assert db.query(Thought).count() == before
    assert bot.prompts == []


def test_link_code_is_single_use_and_expires(bot, client, auth_headers, db):
    code = bot.link_code(auth_headers)
    stored = db.query(TelegramLinkCode).filter(TelegramLinkCode.code_hash == telegram_api.hash_token(code)).one()
    remaining = stored.expires_at - datetime.now(UTC)
    assert timedelta(minutes=9) < remaining <= timedelta(minutes=10)

    chat = random.randint(10**8, 10**12)
    assert bot.send(chat, f"/start {code}")[-1]["text"] == TEXTS["en"]["linked"]
    assert db.query(User).filter(User.telegram_id == chat).one().id == stored.user_id
    assert client.get("/api/telegram/status", headers=auth_headers).json()["connected"] is True

    intruder = random.randint(10**8, 10**12)
    assert TEXTS["en"]["link_invalid"] in texts(bot.send(intruder, f"/start {code}"))
    assert db.query(User).filter(User.telegram_id == intruder).count() == 0

    headers, _ = account(client)
    expired = bot.link_code(headers)
    db.query(TelegramLinkCode).filter(TelegramLinkCode.code_hash == telegram_api.hash_token(expired)).update(
        {TelegramLinkCode.expires_at: datetime.now(UTC) - timedelta(seconds=1)}
    )
    db.commit()
    assert TEXTS["en"]["link_invalid"] in texts(bot.send(intruder, f"/start {expired}"))

    assert client.delete("/api/telegram/link", headers=auth_headers).status_code == 204
    assert bot.send(chat, "hello")[0]["text"].startswith("Connect your LEO account first.")


def test_link_cannot_take_over_another_account(bot, client, auth_headers):
    chat = bot.link(auth_headers)
    headers, _ = account(client)
    replies = bot.send(chat, f"/start {bot.link_code(headers)}")
    assert replies[-1]["text"] == TEXTS["en"]["link_taken"]
    assert client.get("/api/telegram/status", headers=headers).json()["connected"] is False


def test_text_and_voice_are_saved(bot, client, auth_headers):
    chat = bot.link(auth_headers)
    assert bot.send(chat, "Buy apricots tomorrow")[0]["text"].startswith(TEXTS["en"]["saved"])
    reply = bot.send(chat, voice={"file_id": "f", "file_size": 36})[0]["text"]
    assert reply.startswith("Voice words")
    saved = {note["content"]: note for note in notes(client, auth_headers)}
    assert saved["Buy apricots tomorrow"]["content_type"] == "note"
    assert saved["Voice words"]["content_type"] == "voice"
    assert saved["Voice words"]["document_id"]


def test_question_answers_from_notes_with_sources(bot, client, auth_headers):
    chat = bot.link(auth_headers)
    note = client.post("/api/thoughts", headers=auth_headers, json={"title": "Orchard", "content": "Plant forty apricot trees"}).json()
    assert bot.press(chat, "ask")[0]["text"] == TEXTS["en"]["ask_prompt"]
    reply = bot.send(chat, "How many apricot trees should I plant?")[0]["text"]
    assert reply.startswith("Found it [1].")
    assert "Sources:" in reply and "Orchard" in reply and f"/thoughts/{note['id']}" in reply
    assert "Plant forty apricot trees" in bot.prompts[0]
    assert len(notes(client, auth_headers)) == 1

    assert bot.send(chat, "/ask quantum submarine")[0]["text"] == TEXTS["en"]["no_results"]
    assert len(bot.prompts) == 1
    bot.state["answer"] = "NO_ANSWER"
    assert bot.send(chat, "/ask apricot prices")[0]["text"] == TEXTS["en"]["no_results"]

    # After one question, text is saved again.
    assert bot.send(chat, "Next note")[0]["text"].startswith(TEXTS["en"]["saved"])


def test_user_a_never_gets_user_b_notes(bot, client):
    a_headers, _ = account(client)
    b_headers, _ = account(client)
    a_chat = bot.link(a_headers)
    b_chat = bot.link(b_headers)
    bot.send(b_chat, "Secret vault code is 9911")
    bot.send(a_chat, "My garden has roses")

    assert bot.send(a_chat, "/ask What is the secret vault code?")[0]["text"] == TEXTS["en"]["no_results"]
    assert bot.prompts == []

    bot.send(a_chat, "The vault in the museum is old")
    reply = bot.send(a_chat, "/ask vault")[0]["text"]
    assert "9911" not in reply and "Secret vault" not in reply
    assert "9911" not in bot.prompts[-1]

    assert "Secret vault" in bot.send(b_chat, "/ask vault")[0]["text"]
    assert all("9911" not in note["content"] for note in notes(client, a_headers))
    assert [note["content"] for note in notes(client, b_headers)] == ["Secret vault code is 9911"]


def test_group_chats_are_ignored(bot, auth_headers):
    chat = bot.link(auth_headers)
    start = len(bot.calls)
    payload = bot.update(chat, text="/ask anything", chat_type="group")
    assert bot.post(payload).status_code == 200
    spoofed = bot.update(chat, text="/ask anything")
    spoofed["message"]["from"]["id"] = chat + 1
    assert bot.post(spoofed).status_code == 200
    assert bot.messages(start) == []


def test_duplicate_updates_are_ignored(bot, client, auth_headers):
    chat = bot.link(auth_headers)
    payload = bot.update(chat, text="Only once")
    start = len(bot.calls)
    assert bot.post(payload).status_code == 200
    assert bot.post(payload).status_code == 200
    assert len(bot.messages(start)) == 1
    assert len(notes(client, auth_headers)) == 1


def test_bot_applies_daily_limits(bot, client, auth_headers, monkeypatch):
    monkeypatch.setitem(PLAN_LIMITS["pro"], "assistant", 1)
    monkeypatch.setitem(PLAN_LIMITS["pro"], "transcription", 1)
    chat = bot.link(auth_headers)
    bot.send(chat, "Orchard plan")
    assert bot.send(chat, "/ask orchard")[0]["text"].startswith("Found it")
    assert bot.send(chat, "/ask orchard")[0]["text"] == TEXTS["en"]["assistant_limit"].format(limit=1)
    assert len(bot.prompts) == 1
    # The web assistant shares the same quota.
    assert client.post("/api/assistant/ask", headers=auth_headers, json={"message": "orchard"}).status_code == 429

    assert bot.send(chat, voice={"file_id": "f"})[0]["text"].startswith("Voice words")
    assert bot.send(chat, voice={"file_id": "f"})[0]["text"] == TEXTS["en"]["transcription_limit"].format(limit=1)


def test_deploy_registers_webhook_only_in_production(bot, monkeypatch):
    monkeypatch.setattr(migrate, "run_migrations", lambda: None)
    monkeypatch.delenv("VERCEL_ENV", raising=False)
    assert migrate.main() == 0
    monkeypatch.setenv("VERCEL_ENV", "preview")
    monkeypatch.setenv("MIGRATE_ON_PREVIEW", "true")
    assert migrate.main() == 0
    assert bot.calls == []

    monkeypatch.setenv("VERCEL_ENV", "production")
    assert migrate.main() == 0
    method, payload = bot.calls[0]
    assert method == "setWebhook"
    assert payload["url"] == "https://leo.example.test/api/telegram/webhook"
    assert payload["secret_token"] == SECRET
    commands = [payload for method, payload in bot.calls if method == "setMyCommands"]
    assert {payload.get("language_code", "en") for payload in commands} == {"en", "ru", "uz"}


def test_telegram_errors_hide_token(monkeypatch, caplog, capsys):
    settings = get_settings()
    monkeypatch.setattr(settings, "bot_token", TOKEN)
    monkeypatch.setattr(settings, "telegram_webhook_secret", SECRET)
    monkeypatch.setattr(settings, "app_public_url", "https://leo.example.test")
    monkeypatch.setattr(settings, "telegram_api_url", "http://127.0.0.1:1")
    monkeypatch.setenv("VERCEL_ENV", "production")
    monkeypatch.setattr(migrate, "run_migrations", lambda: None)
    with caplog.at_level(logging.DEBUG):
        assert migrate.main() == 0
    output = capsys.readouterr()
    assert "Telegram setup failed" in output.err
    assert TOKEN not in output.err + output.out + caplog.text

    monkeypatch.setattr(telegram.httpx, "post", lambda *a, **k: httpx.Response(401, json={"ok": False, "description": TOKEN}))
    with pytest.raises(telegram.TelegramError) as caught:
        telegram.call("getMe")
    assert TOKEN not in str(caught.value)


def test_webhook_status(bot, client, auth_headers, monkeypatch):
    def fake_call(method, payload=None, **kwargs):
        if method == "getWebhookInfo":
            return {"url": "https://leo.example.test/api/telegram/webhook", "pending_update_count": 0}
        return [{"command": "start"}]

    monkeypatch.setattr(telegram, "call", fake_call)
    body = client.get("/api/telegram/webhook-status", headers=auth_headers).json()
    assert body == {"registered": True, "pending_updates": 0, "has_recent_error": False, "commands": ["start"]}


def _build_init_data(bot_token: str, user: dict, auth_date: int | None = None, tamper_hash: str | None = None) -> str:
    fields = {
        "auth_date": str(int(time.time()) if auth_date is None else auth_date),
        "query_id": "AAHdF6IQAAAAAN0XohDhrOrc",
        "user": json.dumps(user, separators=(",", ":")),
    }
    check_string = "\n".join(f"{key}={value}" for key, value in sorted(fields.items()))
    secret_key = hmac.new(b"WebAppData", bot_token.encode("utf-8"), hashlib.sha256).digest()
    sig = tamper_hash or hmac.new(secret_key, check_string.encode("utf-8"), hashlib.sha256).hexdigest()
    return urlencode({**fields, "hash": sig})


def test_mini_app_login_requires_bot_token(client, monkeypatch):
    monkeypatch.setattr(get_settings(), "bot_token", "")
    init_data = _build_init_data(TOKEN, {"id": 987654321, "first_name": "Aziz"})
    response = client.post("/api/auth/telegram", json={"init_data": init_data})
    assert response.status_code == 503


def test_mini_app_login_verifies_init_data_and_issues_tokens(bot, client, auth_headers):
    chat = bot.link(auth_headers)
    me = client.get("/api/auth/me", headers=auth_headers).json()

    init_data = _build_init_data(TOKEN, {"id": chat, "first_name": "Aziz"})
    response = client.post("/api/auth/telegram", json={"init_data": init_data})
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["user"]["id"] == me["id"]
    assert body["access_token"]
    assert body["refresh_token"]
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {body['access_token']}"}).status_code == 200


def test_mini_app_login_rejects_tampered_and_expired_init_data(bot, client, auth_headers):
    chat = bot.link(auth_headers)
    tampered = _build_init_data(TOKEN, {"id": chat, "first_name": "Aziz"}, tamper_hash="0" * 64)
    assert client.post("/api/auth/telegram", json={"init_data": tampered}).status_code == 401

    expired = _build_init_data(TOKEN, {"id": chat, "first_name": "Aziz"}, auth_date=int(time.time()) - 90_000)
    assert client.post("/api/auth/telegram", json={"init_data": expired}).status_code == 401

    assert client.post("/api/auth/telegram", json={"init_data": "auth_date=12345"}).status_code == 401


def test_mini_app_login_returns_404_when_telegram_not_linked(bot, client):
    unlinked = _build_init_data(TOKEN, {"id": 555666777888, "first_name": "Unlinked"})
    response = client.post("/api/auth/telegram", json={"init_data": unlinked})
    assert response.status_code == 404
