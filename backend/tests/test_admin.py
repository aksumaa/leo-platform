import base64
import io
import random
import time
import uuid
import wave
from datetime import UTC, datetime, timedelta

import httpx
import pytest

from app.core.config import get_settings
from app.models import AdminAuditLog, AdminSession, AdminState, Document, Thought, UsageEvent, User
from app.services import admin_auth, ai, metering, telegram

EMAIL = "owner@example.com"
PASSWORD = "correct-horse-battery-staple"
KEY = b"12345678901234567890"
SECRET = base64.b32encode(KEY).decode()


def code(offset: int = 0) -> str:
    return admin_auth.totp_code(KEY, int(time.time()) // 30 + offset)


def login(client, **overrides):
    body = {"email": EMAIL, "password": PASSWORD, "code": code(), **overrides}
    return client.post("/api/admin/login", json=body)


@pytest.fixture
def configured(monkeypatch, db):
    settings = get_settings()
    monkeypatch.setattr(settings, "admin_email", EMAIL)
    monkeypatch.setattr(settings, "admin_password", PASSWORD)
    monkeypatch.setattr(settings, "admin_totp_secret", SECRET)
    for model in (AdminState, AdminSession, AdminAuditLog):
        db.query(model).delete()
    db.commit()
    return settings


@pytest.fixture
def admin(client, configured):
    response = login(client)
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['token']}"}


def register(client):
    email = f"member-{uuid.uuid4().hex[:8]}@example.com"
    body = client.post("/api/auth/register", json={"email": email, "password": "password123", "full_name": "Member"}).json()
    return {"id": body["user"]["id"], "email": email, "refresh": body["refresh_token"], "headers": {"Authorization": f"Bearer {body['access_token']}"}}


def test_totp_matches_rfc_6238():
    assert admin_auth.totp_code(KEY, 59 // 30) == "287082"
    assert admin_auth.totp_code(KEY, 1111111109 // 30) == "081804"


@pytest.mark.parametrize(
    "field,value",
    [("admin_email", ""), ("admin_password", "short"), ("admin_totp_secret", ""), ("admin_totp_secret", "not base32!"), ("admin_totp_secret", "JBSWY3DP")],
)
def test_panel_is_off_without_valid_config(client, configured, monkeypatch, field, value):
    monkeypatch.setattr(configured, field, value)
    assert client.get("/api/admin/status").json() == {"configured": False}
    assert login(client).json()["code"] == "admin_disabled"
    assert client.get("/api/admin/users").status_code == 503


def test_every_admin_route_rejects_users(client, configured, auth_headers):
    target = uuid.uuid4()
    routes = [
        ("post", "/logout", None), ("get", "/overview", None), ("get", "/users", None), ("get", "/audit", None), ("get", "/reports", None), ("get", "/errors", None), ("post", f"/reports/{target}/resolve", None),
        ("get", f"/users/{target}", None), ("put", f"/users/{target}/plan", {"plan": "pro"}),
        ("put", f"/users/{target}/block", {"blocked": True}),
    ]
    for prefix in ("/api", "/api/v1"):
        for method, path, body in routes:
            for headers in ({}, auth_headers):
                response = client.request(method, f"{prefix}/admin{path}", headers=headers, json=body)
                assert response.status_code == 401, path


def test_login_needs_all_three_factors_and_code_is_single_use(client, configured):
    assert login(client, email="other@example.com").status_code == 401
    assert login(client, password="wrong-password-wrong").status_code == 401
    assert login(client, code=code(10)).status_code == 401
    good = code()
    assert login(client, code=good).status_code == 200
    assert login(client, code=good).status_code == 401


def test_lockout_after_repeated_failures(client, configured, db):
    for _ in range(admin_auth.MAX_FAILURES):
        assert login(client, password="nope").status_code == 401
    assert login(client).status_code == 429
    db.query(AdminState).update({"locked_until": datetime.now(UTC) - timedelta(seconds=1)})
    db.commit()
    assert login(client).status_code == 200


def test_sessions_end_on_logout_expiry_and_rotation(client, admin, db, configured, monkeypatch):
    assert client.get("/api/auth/me", headers=admin).status_code == 401
    assert client.get("/api/admin/overview", headers=admin).headers["cache-control"] == "no-store"
    monkeypatch.setattr(configured, "admin_password", PASSWORD + "-rotated")
    assert client.get("/api/admin/overview", headers=admin).status_code == 401
    monkeypatch.setattr(configured, "admin_password", PASSWORD)
    assert client.post("/api/admin/logout", headers=admin).status_code == 204
    assert client.get("/api/admin/overview", headers=admin).status_code == 401
    second = {"Authorization": f"Bearer {login(client, code=code(1)).json()['token']}"}
    db.query(AdminSession).update({"expires_at": datetime.now(UTC) - timedelta(seconds=1)})
    db.commit()
    assert client.get("/api/admin/overview", headers=second).status_code == 401


def test_user_details_hide_secrets_and_content(client, admin, db):
    member = register(client)
    client.post("/api/thoughts", headers=member["headers"], json={"title": "HiddenTitle", "content": "HiddenBody"})
    db.add(Document(user_id=member["id"], title="HiddenDoc", original_filename="HiddenFile.pdf", file_url="/HiddenUrl",
                    file_type="application/pdf", file_size=2048, storage_key="HiddenKey", extracted_text="HiddenText"))
    db.add(UsageEvent(user_id=member["id"], feature="transcription", model="whisper-1", audio_seconds=90, cost_usd=0.009))
    db.add(UsageEvent(user_id=member["id"], feature="assistant", model="mystery", input_tokens=10, cost_usd=None))
    db.commit()
    password_hash = db.get(User, uuid.UUID(member["id"])).password_hash

    listing = client.get("/api/admin/users", params={"q": member["email"]}, headers=admin)
    detail = client.get(f"/api/admin/users/{member['id']}", headers=admin)
    overview = client.get("/api/admin/overview", headers=admin)
    for response in (listing, detail, overview):
        assert response.status_code == 200
        assert "Hidden" not in response.text and password_hash not in response.text and "password" not in response.text
    row = listing.json()["items"][0]
    assert row["created_at"] and row["last_active_at"] and row["plan"] == "pro"  # New users start on the Pro trial.
    assert (row["notes"], row["uploads"], row["upload_bytes"]) == (1, 1, 2048)
    assert (row["voice_minutes"], row["ai_cost_usd"], row["unpriced_calls"]) == (1.5, 0.009, 1)
    assert detail.json()["content"]["notes"] == 1
    assert overview.json()["users"]["total"] >= 1
    for sort in ("newest", "active", "cost"):
        assert client.get("/api/admin/users", params={"sort": sort}, headers=admin).status_code == 200
    assert client.get(f"/api/admin/users/{uuid.uuid4()}", headers=admin).status_code == 404


def test_plan_block_and_audit(client, admin):
    member = register(client)
    base = f"/api/admin/users/{member['id']}"
    assert client.put(f"{base}/plan", headers=admin, json={"plan": "free"}).json()["plan"] == "free"
    assert client.put(f"{base}/plan", headers=admin, json={"plan": "pro"}).json()["plan"] == "pro"
    assert client.get("/api/admin/users", params={"q": member["email"], "show": "pro"}, headers=admin).json()["total"] == 1
    assert client.put(f"{base}/plan", headers=admin, json={"plan": "gold"}).status_code == 422

    assert client.put(f"{base}/block", headers=admin, json={"blocked": True}).json()["blocked"] is True
    credentials = {"email": member["email"], "password": "password123"}
    assert client.get("/api/auth/me", headers=member["headers"]).status_code == 401
    assert client.post("/api/auth/login", json=credentials).status_code == 403
    assert client.post("/api/auth/refresh", json={"refresh_token": member["refresh"]}).status_code == 401

    assert client.put(f"{base}/block", headers=admin, json={"blocked": False}).json()["blocked"] is False
    assert client.post("/api/auth/login", json=credentials).status_code == 200
    actions = [item["action"] for item in client.get("/api/admin/audit", headers=admin).json()["items"]]
    assert actions == ["unblock", "block", "grant_pro", "remove_pro", "login"]


def test_activity_is_recorded(client, db):
    member = register(client)
    user = db.get(User, uuid.UUID(member["id"]))
    user.last_active_at = datetime.now(UTC) - timedelta(days=2)
    db.commit()
    client.get("/api/auth/me", headers=member["headers"])
    db.refresh(user)
    assert datetime.now(UTC) - user.last_active_at < timedelta(minutes=1)


def test_ai_and_voice_usage_is_metered(client, monkeypatch, db):
    member = register(client)
    settings = get_settings()
    for name, value in {"ai_api_key": "test-ai-key", "ai_base_url": "https://ai.example.test/v1", "ai_provider": "openai-compatible",
                        "ai_model": "gpt-4.1", "transcription_api_key": "", "transcription_base_url": "",
                        "transcription_model": "gpt-transcribe", "embedding_provider": "openai",
                        "embedding_model": "text-embedding-3-small"}.items():
        monkeypatch.setattr(settings, name, value)
    monkeypatch.setattr(ai, "_resolved_models", {})

    def fake_post(url, **kwargs):
        request = httpx.Request("POST", url)
        if url.endswith("/embeddings"):
            body = {"data": [{"embedding": [0.1] * 1536}], "usage": {"prompt_tokens": 1000}}
        elif url.endswith("/audio/transcriptions"):
            body = {"text": "Hello", "usage": {"type": "duration", "seconds": 120}}
        else:
            body = {"choices": [{"message": {"content": "Answer"}}], "usage": {"prompt_tokens": 1000, "completion_tokens": 500}}
        return httpx.Response(200, json=body, request=request)

    monkeypatch.setattr(httpx, "post", fake_post)
    assert client.post("/api/assistant/ask", headers=member["headers"], json={"message": "Hi"}).status_code == 200
    buffer = io.BytesIO()
    with wave.open(buffer, "wb") as out:
        out.setnchannels(1)
        out.setsampwidth(2)
        out.setframerate(8000)
        out.writeframes(b"\x00\x00" * 800)
    response = client.post("/api/transcriptions", headers=member["headers"], data={"consent": "true"},
                           files={"file": ("a.wav", buffer.getvalue(), "audio/wav")})
    assert response.status_code == 200, response.text
    client.get("/api/search", params={"q": "hello"}, headers=member["headers"])

    events = {event.feature: event for event in db.query(UsageEvent).filter(UsageEvent.user_id == uuid.UUID(member["id"]))}
    assert events["assistant"].cost_usd == pytest.approx(0.006)
    assert events["embedding"].cost_usd == pytest.approx(0.00002)
    assert events["transcription"].audio_seconds == 120
    assert events["transcription"].cost_usd == pytest.approx(0.009)
    assert "search" in events
    assert metering._token_cost("openai/gpt-4.1-2025-04-14", 1_000_000, 0) == 2.0
    assert metering._token_cost("unknown", 10, 10) is None


def test_telegram_bot_meters_and_refuses_blocked_users(client, admin, monkeypatch, db):
    member = register(client)
    settings = get_settings()
    monkeypatch.setattr(settings, "bot_token", "123456:test-bot-token")
    monkeypatch.setattr(settings, "telegram_webhook_secret", "hook-secret")
    monkeypatch.setattr(settings, "app_public_url", "https://leo.example.test")
    sent = []
    monkeypatch.setattr(telegram, "call", lambda method, payload=None, **kw: sent.append((payload or {}).get("text")) or True)
    chat = random.randint(10**9, 10**10)
    user = db.get(User, uuid.UUID(member["id"]))
    user.telegram_id = chat
    db.commit()

    def send(text):
        message = {"message_id": 1, "from": {"id": chat, "first_name": "A", "language_code": "en"}, "chat": {"id": chat, "type": "private"}, "text": text}
        response = client.post("/api/telegram/webhook", headers={"X-Telegram-Bot-Api-Secret-Token": "hook-secret"},
                               json={"update_id": random.randint(1, 10**12), "message": message})
        assert response.status_code == 200

    send("first note")
    assert db.query(UsageEvent).filter_by(user_id=user.id, feature="telegram").count() == 1
    client.put(f"/api/admin/users/{member['id']}/block", headers=admin, json={"blocked": True})
    send("second note")
    assert sent[-1] == "Your account has been blocked."
    assert db.query(Thought).filter_by(user_id=user.id).count() == 1


def test_reports_list(client, admin):
    owner, first, second = register(client), register(client), register(client)
    created = client.post(
        "/api/libraries", headers=owner["headers"], json={"name": "Reported shelf", "visibility": "public", "confirm_public": True}
    )
    assert created.status_code == 201, created.text
    url = f"/api/libraries/{created.json()['id']}"
    for member in (first, second):
        assert client.post(f"{url}/report", headers=member["headers"], json={"reason": "Spam links"}).status_code == 201

    def mine():
        body = client.get("/api/admin/reports", headers=admin).json()
        return [item for item in body["items"] if item["library_id"] == created.json()["id"]]

    items = mine()
    assert len(items) == 2
    assert items[0]["library_name"] == "Reported shelf"
    assert items[0]["library_reports"] == 2
    assert items[0]["reason"] == "Spam links"
    assert items[0]["owner"] == {"id": owner["id"], "label": owner["email"], "blocked": False}
    assert {item["reporter"]["id"] for item in items} == {first["id"], second["id"]}

    assert client.put(url, headers=owner["headers"], json={"visibility": "private"}).status_code == 200
    assert mine()[0]["library_name"] is None


def test_resolve_report(client, admin):
    owner, member = register(client), register(client)
    created = client.post(
        "/api/libraries", headers=owner["headers"], json={"name": "Shelf", "visibility": "public", "confirm_public": True}
    ).json()

    def report(reason):
        assert client.post(f"/api/libraries/{created['id']}/report", headers=member["headers"], json={"reason": reason}).status_code == 201

    def mine(state="open"):
        body = client.get(f"/api/admin/reports?state={state}", headers=admin).json()
        return [item for item in body["items"] if item["library_id"] == created["id"]]

    report("Spam")
    [item] = mine()
    assert item["resolved_at"] is None
    url = f"/api/admin/reports/{item['id']}/resolve"
    first = client.post(url, headers=admin).json()
    assert first["resolved_at"]
    assert client.post(url, headers=admin).json() == first
    assert mine() == []
    assert [row["id"] for row in mine("resolved")] == [item["id"]]
    log = client.get("/api/admin/audit", headers=admin).json()["items"]
    assert [entry["target_email"] for entry in log if entry["action"] == "resolve_report"] == [owner["email"]]

    report("Spam again")
    assert mine()[0]["reason"] == "Spam again" and mine("resolved") == []
    assert client.post(f"/api/admin/reports/{uuid.uuid4()}/resolve", headers=admin).status_code == 404
