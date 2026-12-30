import uuid
from datetime import timedelta

import pytest
from sqlalchemy import text

from app.api.auth import OAUTH_HANDOFF_COOKIE, _encode_oauth_cookie
from app.core.config import get_settings
from app.models import User
from app.services import account, login_limit, rate_limit


@pytest.fixture(autouse=True)
def fresh_limits(db):
    db.execute(text("DELETE FROM rate_limit_events"))
    db.commit()
    yield
    db.rollback()
    db.execute(text("DELETE FROM rate_limit_events"))
    db.commit()


def _user(client, db):
    email = f"limit-{uuid.uuid4().hex[:8]}@example.com"
    body = client.post("/api/auth/register", json={"email": email, "password": "password123", "full_name": "Ada"})
    assert body.status_code == 201
    return email, body.json()["user"]["id"]


def _login(client, email, password="wrong-password"):
    return client.post("/api/auth/login", json={"email": email, "password": password})


def _fail(client, email, times):
    for _ in range(times):
        assert _login(client, email).status_code == 401


def _exhaust(client, db, email):
    # Password hashing is slow, so only the last failure goes through the API.
    for _ in range(login_limit.PER_EMAIL - 1):
        rate_limit.hit(db, f"login-email:{email}", login_limit.PER_EMAIL, login_limit.WINDOW)
    _fail(client, email, 1)


def test_too_many_failures_block_even_the_right_password(client, db):
    email, _ = _user(client)
    _exhaust(client, db, email)
    blocked = _login(client, email.upper(), "password123")
    assert blocked.status_code == 429
    assert 0 < int(blocked.headers["Retry-After"]) <= 901
    other, _ = _user(client)
    assert _login(client, other, "password123").status_code == 200


def test_unknown_email_is_limited_the_same_way(client, db):
    _exhaust(client, db, "nobody@example.com")
    assert _login(client, "nobody@example.com").status_code == 429


def test_success_resets_the_count_and_does_not_use_the_ip_budget(client, monkeypatch):
    monkeypatch.setattr(login_limit, "PER_IP", 4)
    email, _ = _user(client)
    for _ in range(5):
        assert _login(client, email, "password123").status_code == 200
    _fail(client, email, 3)
    assert _login(client, email, "password123").status_code == 200
    _fail(client, "one@example.com", 1)
    assert _login(client, "two@example.com").status_code == 429


def test_new_password_and_expiry_lift_the_limit(client, db):
    email, user_id = _user(client)
    _exhaust(client, db, email)
    account.set_password(db, db.get(User, uuid.UUID(user_id)), "another-password")
    db.commit()
    assert _login(client, email, "another-password").status_code == 200
    _exhaust(client, db, email)
    db.execute(text("UPDATE rate_limit_events SET expires_at = now() - interval '1 second'"))
    db.commit()
    assert _login(client, email, "another-password").status_code == 200


def test_google_link_shares_the_limit(client, db):
    email, user_id = _user(client)
    _exhaust(client, db, email)
    cookie = _encode_oauth_cookie(
        get_settings(), {"type": "google_link", "user_id": user_id, "email": email, "sub": "g-1"}, timedelta(minutes=5)
    )
    client.cookies.set(OAUTH_HANDOFF_COOKIE, cookie)
    assert client.post("/api/auth/google/link", json={"password": "password123"}).status_code == 429
