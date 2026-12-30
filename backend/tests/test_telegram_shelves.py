import random
import time
import uuid
from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest
from alembic.config import Config
from alembic.script import ScriptDirectory

from app.api import telegram as telegram_api
from app.core.config import get_settings
from app.models import Document, Library, LibraryMember, TelegramChat, Thought, User
from app.services import telegram
from app.services import telegram_shelves as shelves
from app.services.telegram_text import LANGUAGES, SHELF_TEXTS, TEXTS
from app.services.transcription import Transcript
from tests.test_telegram import TOKEN, _build_init_data, account, bot, notes  # noqa: F401

EN = TEXTS["en"]


def chat_id():
    return random.randint(10**8, 10**12)


def init(chat, **user):
    return {"init_data": _build_init_data(TOKEN, {"id": chat, "first_name": "Aziz", **user})}


def bearer(response):
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def me(client, headers):
    return uuid.UUID(client.get("/api/auth/me", headers=headers).json()["id"])


def library(client, headers, name, **extra):
    response = client.post("/api/libraries", headers=headers, json={"name": name, **extra})
    assert response.status_code in (200, 201), response.text
    return response.json()["id"]


def buttons(message):
    return {b["text"]: b for row in message["reply_markup"]["inline_keyboard"] for b in row}


def press(bot, chat, data, text=""):
    """Press a button and return the edited or new messages."""
    start = len(bot.calls)
    payload = {
        "update_id": random.randint(1, 10**15),
        "callback_query": {
            "id": "cb",
            "from": bot.sender(chat),
            "message": {"message_id": 7, "chat": {"id": chat, "type": "private"}, "text": text},
            "data": data,
        },
    }
    assert bot.post(payload).status_code == 200
    return [p for m, p in bot.calls[start:] if m in ("sendMessage", "editMessageText")]


def tap(bot, chat, message, label):
    return press(bot, chat, buttons(message)[label]["callback_data"], message["text"])


def cb(action, *ids):
    return ":".join(["sh", action, *(shelves.encode_id(uuid.UUID(str(i))) for i in ids)])


def inbox(client, headers):
    return next(l["id"] for l in client.get("/api/libraries", headers=headers).json() if l["kind"] == "inbox")


def test_single_migration_head():
    root = Path(__file__).resolve().parents[1]
    config = Config(str(root / "alembic.ini"))
    config.set_main_option("script_location", str(root / "alembic"))
    script = ScriptDirectory.from_config(config)
    assert len(script.get_heads()) == 1
    assert script.get_revision("a8e4f2c6b913").down_revision == "a8d3e5f10c27"


def test_shelf_texts_cover_every_language():
    assert set(SHELF_TEXTS) == set(LANGUAGES)
    assert all(set(SHELF_TEXTS[code]) == set(SHELF_TEXTS["en"]) for code in LANGUAGES)


def test_move_and_undo(bot, client, auth_headers):
    chat = bot.link(auth_headers)
    work = library(client, auth_headers, "Work")
    saved = bot.send(chat, "Quarterly plan")[0]
    note = notes(client, auth_headers)[0]
    assert note["library_id"] == inbox(client, auth_headers)
    assert EN["choose_shelf"] in saved["text"]
    assert buttons(saved)["Open"]["web_app"]["url"] == f"https://leo.example.test/thoughts/{note['id']}"
    assert all(len(b.get("callback_data", "").encode()) <= 64 for b in buttons(saved).values())

    moved = tap(bot, chat, saved, "Work")[0]
    assert moved["message_id"] == 7 and moved["text"] == "Saved to Work"
    assert notes(client, auth_headers)[0]["library_id"] == work
    assert tap(bot, chat, saved, "Work") == []

    undone = tap(bot, chat, moved, "Undo")[0]
    assert undone["text"].startswith("Moved back to Inbox.")
    assert "Work" in buttons(undone)
    assert notes(client, auth_headers)[0]["library_id"] == inbox(client, auth_headers)
    assert tap(bot, chat, moved, "Undo")[0]["text"] == EN["shelf_unavailable"]


def test_voice_note_moves_with_audio_and_keeps_transcript(bot, client, auth_headers, db, monkeypatch):
    chat = bot.link(auth_headers)
    work = library(client, auth_headers, "Work")
    saved = bot.send(chat, voice={"file_id": "f"})[0]
    moved = tap(bot, chat, saved, "Work")[0]
    assert moved["text"] == "Voice words\n\nSaved to Work"
    note = notes(client, auth_headers)[0]
    assert str(db.get(Document, uuid.UUID(note["document_id"])).library_id) == work

    monkeypatch.setattr(telegram_api, "transcribe", lambda audio, language=None: Transcript("word " * 1500, "en", 2.0))
    replies = bot.send(chat, voice={"file_id": "f"})
    assert "reply_markup" not in replies[0]
    assert EN["choose_shelf"] in replies[-1]["text"]


def test_create_shelf_cancel_and_expiry(bot, client, auth_headers, db):
    chat = bot.link(auth_headers)
    saved = bot.send(chat, "Recipe")[0]
    prompt = tap(bot, chat, saved, "+ New shelf")[0]
    assert prompt["text"] == EN["shelf_name"]
    assert "Work" not in buttons(tap(bot, chat, prompt, "Cancel")[0])

    tap(bot, chat, saved, "+ New shelf")
    assert "60" in bot.send(chat, "x" * 61)[0]["text"]
    created = bot.send(chat, "  Home   cooking ")[0]
    assert created["text"] == "Saved to Home cooking"
    shelf = db.get(Library, uuid.UUID(notes(client, auth_headers)[0]["library_id"]))
    assert (shelf.name, shelf.visibility) == ("Home cooking", "private")

    tap(bot, chat, saved, "+ New shelf")
    db.get(TelegramChat, chat).shelf_until = datetime.now(UTC) - timedelta(seconds=1)
    db.commit()
    assert bot.send(chat, "Late text")[0]["text"].startswith(EN["saved"])
    tap(bot, chat, saved, "+ New shelf")
    bot.send(chat, "/help")
    assert bot.send(chat, "After help")[0]["text"].startswith(EN["saved"])
    assert len(notes(client, auth_headers)) == 3


def test_default_shelf(bot, client, auth_headers, db):
    chat = bot.link(auth_headers)
    work = library(client, auth_headers, "Work")
    library(client, auth_headers, "Home")
    moved = tap(bot, chat, bot.send(chat, "One")[0], "Work")[0]
    assert tap(bot, chat, moved, "Always save here")[0]["text"] == "New notes will always be saved to Work."

    saved = bot.send(chat, "Two")[0]
    assert saved["text"] == "Saved to Work"
    assert notes(client, auth_headers)[0]["library_id"] == work
    picker = tap(bot, chat, saved, "Change shelf")[0]
    assert "Home" in buttons(picker) and "Work" not in buttons(picker)

    settings = bot.send(chat, "/settings")[0]
    assert "Work" in settings["text"]
    assert tap(bot, chat, settings, "Ask each time")[0]["text"] == EN["default_cleared"]
    assert EN["choose_shelf"] in bot.send(chat, "Three")[0]["text"]


def test_shelves_respect_permissions(bot, client, auth_headers, db):
    chat = bot.link(auth_headers)
    other, _ = account(client)
    private = library(client, other, "Secret")
    shared = library(client, other, "Team", visibility="selected")
    readonly = library(client, other, "Read only", visibility="selected")
    uid = me(client, auth_headers)
    db.add(LibraryMember(library_id=uuid.UUID(shared), user_id=uid, role="editor"))
    db.add(LibraryMember(library_id=uuid.UUID(readonly), user_id=uid, role="viewer"))
    db.commit()

    saved = bot.send(chat, "Mine")[0]
    assert set(buttons(saved)) == {"👥 Team", "+ New shelf", "Open"}
    note = notes(client, auth_headers)[0]["id"]
    foreign = client.post("/api/thoughts", headers=other, json={"title": "F", "content": "F", "library_id": shared}).json()["id"]
    for data in (cb("m", note, private), cb("d", note, readonly), cb("m", foreign, shared), cb("n", foreign), "sh:m:bad", "sh:zz"):
        assert press(bot, chat, data)[0]["text"] == EN["shelf_unavailable"]

    moved = tap(bot, chat, saved, "👥 Team")[0]
    tap(bot, chat, moved, "Always save here")
    db.query(LibraryMember).filter_by(library_id=uuid.UUID(shared), user_id=uid).delete()
    db.commit()
    assert EN["choose_shelf"] in bot.send(chat, "After removal")[0]["text"]
    assert notes(client, auth_headers)[0]["library_id"] == inbox(client, auth_headers)
    assert db.get(Thought, uuid.UUID(foreign)).library_id == uuid.UUID(shared)


def test_disconnect_forgets_default_shelf(bot, client, auth_headers, db):
    chat = bot.link(auth_headers)
    work = library(client, auth_headers, "Work")
    tap(bot, chat, tap(bot, chat, bot.send(chat, "One")[0], "Work")[0], "Always save here")
    assert str(db.get(TelegramChat, chat).default_library_id) == work
    assert client.delete("/api/telegram/link", headers=auth_headers).status_code == 204
    db.expire_all()
    assert db.get(TelegramChat, chat).default_library_id is None


def test_edit_failure_falls_back_to_new_message(bot, client, auth_headers, monkeypatch):
    chat = bot.link(auth_headers)
    library(client, auth_headers, "Work")
    saved = bot.send(chat, "One")[0]
    original = telegram.call

    def flaky(method, payload=None, **kw):
        if method == "editMessageText":
            raise telegram.TelegramError("cannot edit")
        return original(method, payload, **kw)

    monkeypatch.setattr(telegram, "call", flaky)
    assert tap(bot, chat, saved, "Work")[0]["text"] == "Saved to Work"


@pytest.mark.parametrize("language", LANGUAGES)
def test_shelf_prompt_is_localized(bot, client, auth_headers, language):
    chat = bot.link(auth_headers)
    bot.press(chat, f"lang:{language}")
    saved = bot.send(chat, "Hello")[0]
    assert TEXTS[language]["choose_shelf"] in saved["text"]
    assert TEXTS[language]["new_shelf"] in buttons(saved)


def test_webapp_register_then_login(bot, client, db):
    chat = chat_id()
    bot.press(chat, "lang:ru")
    body = init(chat, last_name="K", language_code="uz")
    assert client.post("/api/telegram/webapp/status", json=body).json() == {"linked": False, "language": "ru"}
    created = client.post("/api/telegram/webapp/register", json=body)
    headers = bearer(created)
    user = created.json()["user"]
    assert (user["email"], user["has_password"], user["full_name"], user["preferred_language"]) == (None, False, "Aziz K", "ru")
    assert inbox(client, headers)
    assert client.post("/api/telegram/webapp/register", json=body).json()["user"]["id"] == user["id"]
    assert client.post("/api/auth/telegram", json=body).json()["user"]["id"] == user["id"]
    assert TEXTS["ru"]["choose_shelf"] in bot.send(chat, "Привет")[0]["text"]

    db.get(User, uuid.UUID(user["id"])).blocked_at = datetime.now(UTC)
    db.commit()
    assert client.post("/api/telegram/webapp/register", json=body).status_code == 403


def test_webapp_link(bot, client, auth_headers):
    chat = chat_id()
    assert client.post("/api/telegram/webapp/link", json=init(chat)).status_code == 401
    for _ in range(2):
        assert client.post("/api/telegram/webapp/link", headers=auth_headers, json=init(chat)).json()["connected"] is True
    again = client.post("/api/telegram/webapp/link", headers=auth_headers, json=init(chat_id()))
    assert (again.status_code, again.json()["code"]) == (409, "already_connected")
    other, _ = account(client)
    taken = client.post("/api/telegram/webapp/link", headers=other, json=init(chat))
    assert (taken.status_code, taken.json()["code"]) == (409, "telegram_taken")


@pytest.mark.parametrize("path", ["status", "register", "link"])
def test_webapp_rejects_bad_init_data(bot, client, auth_headers, monkeypatch, path):
    url = f"/api/telegram/webapp/{path}"
    user = {"id": chat_id()}
    cases = [
        (_build_init_data(TOKEN, user, tamper_hash="0" * 64), "invalid_init_data"),
        (_build_init_data(TOKEN, user, tamper_hash="é" * 64), "invalid_init_data"),
        (_build_init_data(TOKEN, {"id": 2**70}), "invalid_init_data"),
        (_build_init_data(TOKEN, {**user, "is_bot": True}), "invalid_init_data"),
        (_build_init_data(TOKEN, user, auth_date=int(time.time()) - 90_000), "expired_init_data"),
    ]
    for data, code in cases:
        response = client.post(url, headers=auth_headers, json={"init_data": data})
        assert (response.status_code, response.json()["code"]) == (400, code)
    monkeypatch.setattr(get_settings(), "bot_token", "")
    response = client.post(url, headers=auth_headers, json=init(user["id"]))
    assert (response.status_code, response.json()["code"]) == (503, "not_configured")


def test_credentials_before_disconnect(bot, client, auth_headers):
    headers = bearer(client.post("/api/telegram/webapp/register", json=init(chat_id())))
    refused = client.delete("/api/telegram/link", headers=headers)
    assert (refused.status_code, refused.json()["code"]) == (409, "credentials_required")

    _, taken = account(client)
    assert client.post("/api/auth/credentials", headers=headers, json={"email": taken, "password": "password123"}).status_code == 409
    email = f"new-{uuid.uuid4().hex[:8]}@example.com"
    body = {"email": email, "password": "password123"}
    assert client.post("/api/auth/credentials", headers=auth_headers, json=body).status_code == 409
    added = client.post("/api/auth/credentials", headers=headers, json=body)
    assert added.status_code == 200 and added.json()["has_password"] is True
    assert client.post("/api/auth/login", json=body).status_code == 200
    assert client.delete("/api/telegram/link", headers=headers).status_code == 204
