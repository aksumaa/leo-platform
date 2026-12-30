import re
import smtplib
import ssl
import uuid
from datetime import UTC, datetime, timedelta
from pathlib import Path
from urllib.parse import parse_qs, urlparse

import pytest

from app.core.config import get_settings
from app.core.security import hash_token
from app.models import (
    ContentSave,
    Document,
    Library,
    LibraryMember,
    PasswordResetToken,
    TelegramChat,
    TelegramUpdate,
    Thought,
    User,
    UserAuthAccount,
)
from app.services import account, mailer, rate_limit, storage, telegram


class FakeSMTP:
    sent: list = []
    calls: list = []
    fail: Exception | None = None

    def __init__(self, host, port, timeout=None, context=None):
        FakeSMTP.calls.append(("connect", host, port))

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False

    def starttls(self, context=None):
        assert isinstance(context, ssl.SSLContext) and context.verify_mode == ssl.CERT_REQUIRED
        FakeSMTP.calls.append(("starttls",))

    def login(self, user, password):
        FakeSMTP.calls.append(("login", user, password))

    def send_message(self, message):
        if FakeSMTP.fail:
            raise FakeSMTP.fail
        FakeSMTP.calls.append(("send",))
        FakeSMTP.sent.append(message)


@pytest.fixture(autouse=True)
def clean_limits(db):
    db.query(TelegramUpdate).filter(TelegramUpdate.update_id < 0).delete()
    db.commit()


@pytest.fixture
def smtp(monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "smtp_host", "smtp.gmail.com")
    monkeypatch.setattr(settings, "smtp_port", 587)
    monkeypatch.setattr(settings, "smtp_username", "leo@gmail.com")
    monkeypatch.setattr(settings, "smtp_password", "abcd efgh ijkl mnop")
    monkeypatch.setattr(settings, "smtp_from", "leo@gmail.com")
    monkeypatch.setattr(settings, "app_public_url", "https://leo.example.test")
    monkeypatch.setattr(settings, "google_client_id", "")
    monkeypatch.setattr(smtplib, "SMTP", FakeSMTP)
    FakeSMTP.sent, FakeSMTP.calls, FakeSMTP.fail = [], [], None
    return FakeSMTP


def _body(message) -> str:
    return message.get_body(("plain",)).get_content()


def _token(message) -> str:
    return re.search(r"https://leo\.example\.test/reset-password#token=([\w-]+)", _body(message)).group(1)


def _code(message) -> str:
    return re.search(r"\b(\d{6})\b", _body(message)).group(1)


def _headers(tokens):
    return {"Authorization": f"Bearer {tokens['access_token']}"}


def _register(client):
    email = f"acc-{uuid.uuid4().hex[:10]}@example.com"
    response = client.post("/api/auth/register", json={"email": email, "password": "password123", "full_name": "Ada"})
    assert response.status_code == 201
    tokens = response.json()
    return email, uuid.UUID(tokens["user"]["id"]), tokens


def _login(client, email, password="password123"):
    return client.post("/api/auth/login", json={"email": email, "password": password})


def _passwordless(client, db):
    email, user_id, tokens = _register(client)
    user = db.get(User, user_id)
    user.password_hash = None
    sub = f"sub-{uuid.uuid4().hex}"
    db.add(UserAuthAccount(user_id=user_id, provider="google", provider_user_id=sub))
    db.commit()
    tokens = client.post("/api/auth/refresh", json={"refresh_token": tokens["refresh_token"]}).json()
    return email, user_id, tokens, sub


def _forgot(client, email, **extra):
    return client.post("/api/auth/forgot-password", json={"email": email, **extra})


def _reset(client, token, password="newpassword1"):
    return client.post("/api/auth/reset-password", json={"token": token, "password": password})


def test_reset_flow(client, db, smtp):
    email, user_id, tokens = _register(client)
    known = _forgot(client, email.upper(), language="uz")
    unknown = _forgot(client, "nobody-here@example.com")
    assert known.status_code == unknown.status_code == 200
    assert known.json() == unknown.json()

    assert len(smtp.sent) == 1
    assert smtp.calls == [
        ("connect", "smtp.gmail.com", 587),
        ("starttls",),
        ("login", "leo@gmail.com", "abcdefghijklmnop"),
        ("send",),
    ]
    message = smtp.sent[0]
    assert message["To"] == email and message["Subject"] == mailer.TEXTS["uz"]["reset_subject"]
    raw = _token(message)
    row = db.query(PasswordResetToken).filter_by(user_id=user_id).one()
    assert row.token_hash == hash_token(raw) != raw
    assert row.expires_at - row.created_at == timedelta(minutes=30)

    assert _reset(client, raw).status_code == 200
    again = _reset(client, raw, "anotherpass1")
    assert again.status_code == 400 and again.json()["code"] == "invalid_token"
    assert _login(client, email).status_code == 401
    assert _login(client, email, "newpassword1").status_code == 200
    assert client.get("/api/auth/me", headers=_headers(tokens)).status_code == 401
    assert client.post("/api/auth/refresh", json={"refresh_token": tokens["refresh_token"]}).status_code == 401


def test_expired_and_superseded_tokens(client, db, smtp):
    email, user_id, _ = _register(client)
    _forgot(client, email)
    first = _token(smtp.sent[0])
    db.query(PasswordResetToken).filter_by(user_id=user_id).update({"expires_at": datetime.now(UTC) - timedelta(seconds=1)})
    db.commit()
    assert _reset(client, first).status_code == 400

    _forgot(client, email)
    _forgot(client, email)
    assert _reset(client, _token(smtp.sent[2])).status_code == 200
    assert _reset(client, _token(smtp.sent[1])).status_code == 400


def test_reset_rate_limits_do_not_reveal_accounts(client, smtp):
    email, _, _ = _register(client)
    for address in (email, "ghost@example.com"):
        assert [_forgot(client, address).status_code for _ in range(3)] == [200] * 3
        limited = _forgot(client, address)
        assert limited.status_code == 429 and limited.json()["code"] == "rate_limited"
        assert int(limited.headers["Retry-After"]) > 0
    assert len(smtp.sent) == 3
    assert _forgot(client, "a1@example.com").status_code == 200
    assert _forgot(client, "a2@example.com").status_code == 200
    assert _forgot(client, "a3@example.com").status_code == 429

    codes = [_reset(client, "x" * 40).status_code for _ in range(21)]
    assert codes[:20] == [400] * 20 and codes[20] == 429


def test_rate_limit_window_expires(db):
    window = timedelta(minutes=5)
    assert rate_limit.hit(db, "k", 1, window) == 0
    assert rate_limit.hit(db, "k", 1, window) > 0
    db.query(TelegramUpdate).filter(TelegramUpdate.update_id < 0).update({"created_at": datetime.now(UTC) - window * 2})
    db.commit()
    assert rate_limit.hit(db, "k", 1, window) == 0


def test_smtp_failure_and_blocked_user_look_the_same(client, db, smtp):
    email, user_id, _ = _register(client)
    smtp.fail = smtplib.SMTPServerDisconnected("down")
    assert _forgot(client, email).json() == _forgot(client, "none@example.com").json()
    assert db.query(PasswordResetToken).filter_by(user_id=user_id).count() == 0

    smtp.fail = None
    db.get(User, user_id).blocked_at = datetime.now(UTC)
    db.commit()
    assert _forgot(client, email).status_code == 200
    assert smtp.sent == []


def test_mail_requires_starttls(smtp, monkeypatch):
    def refuse(self, context=None):
        raise smtplib.SMTPNotSupportedError("no tls")

    monkeypatch.setattr(FakeSMTP, "starttls", refuse)
    with pytest.raises(mailer.MailError):
        mailer.send("a@example.com", "s", "b")
    assert [call[0] for call in smtp.calls] == ["connect"]


def test_change_password_ends_other_sessions(client):
    email, _, current = _register(client)
    other = _login(client, email).json()

    def change(old, new):
        return client.post(
            "/api/account/password/change",
            headers=_headers(current),
            json={"current_password": old, "new_password": new, "refresh_token": current["refresh_token"]},
        )

    wrong = change("wrongpass", "newpassword1")
    assert wrong.status_code == 400 and wrong.json()["code"] == "invalid_password"
    assert change("password123", "password123").json()["code"] == "same_password"
    assert change("password123", "short").status_code == 422
    changed = change("password123", "newpassword1")
    assert changed.status_code == 200
    assert client.get("/api/auth/me", headers=_headers(changed.json())).status_code == 200
    assert client.get("/api/auth/me", headers=_headers(other)).status_code == 401
    assert client.post("/api/auth/refresh", json={"refresh_token": other["refresh_token"]}).status_code == 401
    assert _login(client, email, "newpassword1").status_code == 200


def test_password_guessing_is_limited(client):
    _, _, tokens = _register(client)
    codes = [
        client.post("/api/account/delete", headers=_headers(tokens), json={"password": "nope"}).status_code
        for _ in range(11)
    ]
    assert codes == [400] * 10 + [429]


def test_set_password_with_email_code(client, db, smtp):
    email, user_id, tokens, _ = _passwordless(client, db)
    headers = _headers(tokens)
    db.get(User, user_id).telegram_id = 987654321
    db.commit()
    state = client.get("/api/account/security", headers=headers).json()
    assert state["has_password"] is False and state["methods"] == ["email"]
    assert client.post("/api/account/reauth/code", headers=headers, json={"method": "telegram"}).status_code == 400

    def attempt(**extra):
        return client.post("/api/account/password/set", headers=headers, json={"new_password": "newpassword1", **extra})

    assert attempt().json()["code"] == "reauth_required"
    assert client.post("/api/account/reauth/code", headers=headers, json={"method": "email"}).status_code == 200
    code = _code(smtp.sent[0])
    wrong = "000000" if code != "000000" else "111111"
    assert attempt(code=wrong).json()["code"] == "invalid_code"
    done = attempt(code=code)
    assert done.status_code == 200
    assert _login(client, email, "newpassword1").status_code == 200
    again = client.post(
        "/api/account/password/set", headers=_headers(done.json()), json={"new_password": "newpassword2", "code": code}
    )
    assert again.status_code == 409


def test_google_reauth(client, db, monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "google_client_id", "cid")
    monkeypatch.setattr(settings, "google_client_secret", "secret")
    monkeypatch.setattr(settings, "google_redirect_uri", "http://testserver/api/auth/google/callback")
    monkeypatch.setattr(settings, "app_public_url", "http://localhost:3000")
    email, user_id, tokens, sub = _passwordless(client, db)
    headers = _headers(tokens)
    identity = {"sub": "someone-else", "email": email, "name": "", "picture": None}
    monkeypatch.setattr("app.api.auth.exchange_code", lambda *args: {"id_token": "t"})
    monkeypatch.setattr("app.api.auth.verify_id_token", lambda *args, **kwargs: identity)

    def roundtrip(state=None):
        url = client.post("/api/account/reauth/google", headers=headers, json={"action": "delete"}).json()["url"]
        query = parse_qs(urlparse(url).query)
        response = client.get(
            "/api/auth/google/callback", params={"code": "c", "state": state or query["state"][0]}, follow_redirects=False
        )
        return response.headers["location"]

    assert roundtrip() == "http://localhost:3000/settings?reauth=mismatch&for=delete"
    identity["sub"] = sub
    assert "reauth=failed" in roundtrip(state="forged")
    assert client.post("/api/account/delete", headers=headers, json={}).json()["code"] == "reauth_required"
    assert "reauth=ok" in roundtrip()
    assert client.get("/api/account/security", headers=headers).json()["google_confirmed"] is True
    assert client.post("/api/account/delete", headers=headers, json={}).status_code == 204
    db.expire_all()
    assert db.get(User, user_id) is None


def test_telegram_code_for_accounts_without_email(client, db, monkeypatch):
    monkeypatch.setattr(get_settings(), "bot_token", "1:test")
    sent = []
    monkeypatch.setattr(telegram, "call", lambda method, payload=None, **kw: sent.append(payload) or True)
    _, user_id, _ = _register(client)
    user = db.get(User, user_id)
    user.password_hash, user.telegram_id = None, 555000111
    db.commit()
    # users.email is required in this schema, so stand in for an account without one.
    monkeypatch.setattr(account, "reauth_methods", lambda *_: ["telegram"])
    account.send_code(db, user, "telegram", "ru")
    assert sent[0]["chat_id"] == 555000111
    code = re.search(r"\d{6}", sent[0]["text"]).group(0)
    account.consume_proof(db, user, code, None)
    db.commit()
    with pytest.raises(account.AccountError):
        account.consume_proof(db, user, code, None)


def _upload(client, headers, library_id=None):
    data = {"library_id": str(library_id)} if library_id else {}
    response = client.post("/api/documents", headers=headers, files={"file": ("a.txt", b"hello", "text/plain")}, data=data)
    assert response.status_code == 201, response.text
    return uuid.UUID(response.json()["id"])


def test_delete_account_removes_files_and_warns_about_shared(client, db, monkeypatch, tmp_path):
    monkeypatch.setattr(get_settings(), "storage_backend", "local")
    monkeypatch.setattr(get_settings(), "storage_dir", str(tmp_path))
    email, user_id, tokens = _register(client)
    _, friend_id, friend = _register(client)
    headers = _headers(tokens)
    db.get(User, user_id).telegram_id = 444000222
    db.add(TelegramChat(telegram_id=444000222))
    mine = Library(user_id=user_id, name="Mine", visibility="selected")
    theirs = Library(user_id=friend_id, name="Theirs", visibility="selected")
    db.add_all([mine, theirs])
    db.flush()
    mine_id, theirs_id = mine.id, theirs.id
    db.add_all(
        [
            LibraryMember(library_id=mine_id, user_id=friend_id, role="editor"),
            LibraryMember(library_id=theirs_id, user_id=user_id, role="editor"),
        ]
    )
    kept = Thought(user_id=friend_id, library_id=mine_id, title="Friend note")
    gone = Thought(user_id=user_id, library_id=theirs_id, title="My note")
    db.add_all([kept, gone])
    db.flush()
    kept_id, gone_id = kept.id, gone.id
    db.add(ContentSave(user_id=friend_id, thought_id=gone_id))
    db.commit()

    doc = _upload(client, headers)
    friend_doc = _upload(client, _headers(friend), mine_id)
    path = Path(tmp_path) / db.get(Document, doc).storage_key
    friend_path = Path(tmp_path) / db.get(Document, friend_doc).storage_key
    orphan = Path(tmp_path) / storage.store_bytes(user_id, "o.txt", b"x", "text/plain")

    impact = client.get("/api/account/deletion", headers=headers).json()
    assert impact["owned"] == [{"id": str(mine_id), "name": "Mine", "members": 1, "public": False}]
    assert impact["joined"] == [{"id": str(theirs_id), "name": "Theirs", "contributions": 1}]

    def remove(**body):
        return client.post("/api/account/delete", headers=headers, json=body)

    assert remove(password="password123").json()["code"] == "confirm_shared"
    assert remove(password="wrong", confirm_shared=True).json()["code"] == "invalid_password"

    with monkeypatch.context() as patch:
        patch.setattr(storage, "delete_user_files", lambda *a: (_ for _ in ()).throw(OSError("down")))
        assert remove(password="password123", confirm_shared=True).status_code == 502
    assert client.get("/api/auth/me", headers=headers).status_code == 200

    assert remove(password="password123", confirm_shared=True).status_code == 204
    assert not path.exists() and not orphan.exists() and friend_path.exists()
    db.expire_all()
    assert db.get(User, user_id) is None and db.get(Thought, gone_id) is None
    assert db.get(TelegramChat, 444000222) is None
    assert db.get(Thought, kept_id).library_id is None
    assert _login(client, email).status_code == 401
    assert client.get("/api/auth/me", headers=headers).status_code == 401


def test_delete_s3_files(monkeypatch):
    user_id = uuid.uuid4()
    deleted = []

    class FakeS3:
        def get_paginator(self, name):
            return self

        def paginate(self, Bucket, Prefix):
            assert Prefix == f"{user_id}/"
            return [{"Contents": [{"Key": f"{Prefix}orphan"}]}]

        def delete_object(self, Bucket, Key):
            deleted.append(Key)

    monkeypatch.setattr(get_settings(), "storage_backend", "s3")
    monkeypatch.setattr(storage, "_s3", lambda: FakeS3())
    storage.delete_user_files(user_id, [f"{user_id}/known"])
    assert sorted(deleted) == [f"{user_id}/known", f"{user_id}/orphan"]
