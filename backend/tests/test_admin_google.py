from datetime import UTC, datetime, timedelta
from urllib.parse import parse_qs, urlparse

import pytest
from sqlalchemy import text

from app.api.admin_google import SESSION_COOKIE, STATE_COOKIE
from app.models import AdminAuditLog, AdminSession, RefreshToken, User
from tests.test_admin import EMAIL, admin, configured, login  # noqa: F401
from tests.test_google_auth import google_idp  # noqa: F401

H = {"X-LEO-Admin": "1"}
DENIED = "http://localhost:3000/admin?google=denied"


@pytest.fixture(autouse=True)
def clean(db):
    db.execute(text("DELETE FROM rate_limit_events"))
    db.commit()


def start(client):
    response = client.get("/api/admin/google/start", follow_redirects=False)
    assert response.status_code == 302
    query = parse_qs(urlparse(response.headers["location"]).query)
    assert query["redirect_uri"] == ["http://testserver/api/auth/google/callback"]
    return query["state"][0], query["nonce"][0]


def finish(client, state):
    return client.get(f"/api/auth/google/callback?code=auth-code-123&state={state}", follow_redirects=False)


def sign_in(client, idp, **claims):
    state, nonce = start(client)
    idp.set_claims(**{"email": EMAIL, "nonce": nonce, **claims})
    return finish(client, state)


def actions(db):
    db.expire_all()
    return [row.action for row in db.query(AdminAuditLog).order_by(AdminAuditLog.created_at)]


def test_admin_email_gets_a_seven_day_cookie(client, db, configured, google_idp):  # noqa: F811
    assert client.get("/api/admin/status", headers=H).json() == {"configured": True, "google": True, "signed_in": False}
    users, tokens = db.query(User).count(), db.query(RefreshToken).count()
    response = sign_in(client, google_idp, email=EMAIL.upper())
    assert response.headers["location"] == "http://localhost:3000/admin"
    cookie = next(c for c in response.headers.get_list("set-cookie") if c.startswith(SESSION_COOKIE))
    assert "HttpOnly" in cookie and "Max-Age=604800" in cookie and "SameSite=lax" in cookie
    assert "leo_google_handoff" not in str(response.headers.get_list("set-cookie"))
    assert (db.query(User).count(), db.query(RefreshToken).count()) == (users, tokens)
    left = db.query(AdminSession).one().expires_at - datetime.now(UTC)
    assert timedelta(days=6, hours=23) < left <= timedelta(days=7)

    assert client.get("/api/admin/status", headers=H).json()["signed_in"] is True
    assert client.get("/api/admin/overview", headers=H).status_code == 200
    assert client.get("/api/admin/coins", headers=H).status_code == 200

    token = client.cookies.get(SESSION_COOKIE)
    assert client.post("/api/admin/logout", headers=H).status_code == 204
    assert client.cookies.get(SESSION_COOKIE) is None
    client.cookies.set(SESSION_COOKIE, token)
    assert client.get("/api/admin/overview", headers=H).status_code == 401
    assert actions(db) == ["login_google", "logout"]


def test_cookie_is_secure_in_production(client, configured, google_idp, monkeypatch):  # noqa: F811
    monkeypatch.setattr(configured, "app_env", "production")
    # The test client drops Secure cookies over http, so replay the state cookie by hand.
    cookie = client.get("/api/admin/google/start", follow_redirects=False)
    query = parse_qs(urlparse(cookie.headers["location"]).query)
    google_idp.set_claims(email=EMAIL, nonce=query["nonce"][0])
    value = cookie.headers["set-cookie"].split(";")[0]
    client.cookies.clear()
    response = client.get(
        f"/api/auth/google/callback?code=auth-code-123&state={query['state'][0]}",
        headers={"Cookie": value},
        follow_redirects=False,
    )
    session = next(c for c in response.headers.get_list("set-cookie") if c.startswith(SESSION_COOKIE))
    assert "Secure" in session and "HttpOnly" in session


@pytest.mark.parametrize(
    "claims",
    [{"email": "someone@example.com"}, {"email_verified": False}, {"nonce": "other"}, {"aud": "other-client"}],
)
def test_everyone_else_gets_the_same_refusal(client, db, configured, google_idp, claims):  # noqa: F811
    users = db.query(User).count()
    response = sign_in(client, google_idp, **claims)
    assert response.headers["location"] == DENIED
    assert db.query(AdminSession).count() == 0 and db.query(User).count() == users
    assert actions(db) == ["login_google_failed"]


def test_state_is_bound_to_the_browser_and_single_use(client, configured, google_idp):  # noqa: F811
    state, nonce = start(client)
    google_idp.set_claims(email=EMAIL, nonce=nonce)
    saved = client.cookies.get(STATE_COOKIE)
    assert finish(client, "admin.forged").headers["location"] == DENIED
    client.cookies.clear()
    assert finish(client, state).headers["location"] == DENIED
    client.cookies.set(STATE_COOKIE, saved)
    assert finish(client, state).headers["location"] == "http://localhost:3000/admin"
    client.cookies.clear()
    client.cookies.set(STATE_COOKIE, saved)
    assert finish(client, state).headers["location"] == DENIED


def test_csrf_and_session_separation(client, configured, google_idp, auth_headers):  # noqa: F811
    user_token = auth_headers["Authorization"].split()[1]
    client.cookies.set(SESSION_COOKIE, user_token)
    assert client.get("/api/admin/overview", headers=H).status_code == 401
    client.cookies.clear()

    sign_in(client, google_idp)
    token = client.cookies.get(SESSION_COOKIE)
    assert client.post("/api/admin/logout").status_code == 403
    assert client.post("/api/admin/logout", headers={**H, "Origin": "https://evil.example"}).status_code == 403
    assert client.get("/api/admin/overview", headers=auth_headers).status_code == 401
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"}).status_code == 401
    client.cookies.clear()
    for bearer in (token, f"cookie:{token}"):
        assert client.get("/api/admin/overview", headers={"Authorization": f"Bearer {bearer}"}).status_code == 401


def test_password_fallback_still_works(client, configured, google_idp):  # noqa: F811
    assert login(client).status_code == 200


def test_user_account_with_admin_email_has_no_admin_access(client, configured):  # noqa: F811
    body = {"email": EMAIL, "password": "password123", "full_name": "Same Email"}
    response = client.post("/api/auth/register", json=body)
    assert response.status_code == 201, response.text
    headers = {**H, "Authorization": f"Bearer {response.json()['access_token']}"}
    assert client.get("/api/admin/overview", headers=headers).status_code == 401
    assert client.get("/api/admin/status", headers=headers).json()["signed_in"] is False
