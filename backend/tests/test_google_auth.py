import base64
import time
import uuid
from urllib.parse import parse_qs, urlparse

import pytest
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from jose import jwt

from app.core.config import get_settings
from app.models import User, UserAuthAccount
from app.services import google_oauth


def _b64uint(value: int) -> str:
    raw = value.to_bytes((value.bit_length() + 7) // 8, "big")
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


@pytest.fixture
def google_idp(monkeypatch):
    private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    public_numbers = private_key.public_key().public_numbers()
    private_pem = private_key.private_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PrivateFormat.PKCS8,
        encryption_algorithm=serialization.NoEncryption(),
    )
    jwks = {
        "keys": [
            {
                "kty": "RSA",
                "kid": "test-kid",
                "use": "sig",
                "alg": "RS256",
                "n": _b64uint(public_numbers.n),
                "e": _b64uint(public_numbers.e),
            }
        ]
    }
    settings = get_settings()
    monkeypatch.setattr(settings, "google_client_id", "google-client-id.apps.googleusercontent.com")
    monkeypatch.setattr(settings, "google_client_secret", "google-client-secret")
    monkeypatch.setattr(settings, "google_redirect_uri", "http://testserver/api/auth/google/callback")
    monkeypatch.setattr(settings, "app_public_url", "http://localhost:3000")
    monkeypatch.setattr(google_oauth, "fetch_jwks", lambda: jwks)

    state_box = {"claims": None}

    def fake_exchange(code, client_id, client_secret, redirect_uri):
        assert code == "auth-code-123"
        assert client_id == settings.google_client_id
        assert client_secret == settings.google_client_secret
        assert redirect_uri == settings.google_redirect_uri
        token = jwt.encode(
            state_box["claims"],
            private_pem,
            algorithm="RS256",
            headers={"kid": "test-kid"},
        )
        return {"id_token": token}

    monkeypatch.setattr("app.api.auth.exchange_code", fake_exchange)

    class Helper:
        def set_claims(self, **overrides):
            now = int(time.time())
            claims = {
                "iss": "https://accounts.google.com",
                "aud": settings.google_client_id,
                "sub": f"google-sub-{uuid.uuid4().hex[:8]}",
                "email": f"g-{uuid.uuid4().hex[:8]}@example.com",
                "email_verified": True,
                "name": "Google User",
                "picture": "https://example.com/avatar.png",
                "iat": now,
                "exp": now + 300,
            }
            claims.update(overrides)
            state_box["claims"] = claims
            return claims

    return Helper()


def _start_oauth(client):
    resp = client.get("/api/auth/google/start", follow_redirects=False)
    assert resp.status_code == 302
    parsed = urlparse(resp.headers["location"])
    assert parsed.netloc == "accounts.google.com"
    qs = parse_qs(parsed.query)
    return qs["state"][0], qs["nonce"][0]


def test_google_start_requires_configuration(client, monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "google_client_id", "")
    monkeypatch.setattr(settings, "google_client_secret", "")
    resp = client.get("/api/auth/google/start", follow_redirects=False)
    assert resp.status_code == 503


def test_google_callback_rejects_bad_state_and_cancel(client, google_idp):
    state, _nonce = _start_oauth(client)

    bad = client.get(f"/api/auth/google/callback?code=auth-code-123&state=wrong-{state}", follow_redirects=False)
    assert bad.status_code == 302
    assert bad.headers["location"] == "http://localhost:3000/login?google_error=invalid_state"

    _start_oauth(client)
    cancelled = client.get("/api/auth/google/callback?error=access_denied", follow_redirects=False)
    assert cancelled.status_code == 302
    assert cancelled.headers["location"] == "http://localhost:3000/login?google_error=cancelled"


def test_google_callback_verifies_id_token_and_creates_new_user_without_url_tokens(client, db, google_idp):
    state, nonce = _start_oauth(client)
    claims = google_idp.set_claims(nonce=nonce)

    cb = client.get(f"/api/auth/google/callback?code=auth-code-123&state={state}", follow_redirects=False)
    assert cb.status_code == 302
    assert cb.headers["location"] == "http://localhost:3000/login?google=complete"
    assert "access_token" not in cb.headers["location"]
    assert "refresh_token" not in cb.headers["location"]

    session_resp = client.post("/api/auth/google/session")
    assert session_resp.status_code == 200, session_resp.text
    tokens = session_resp.json()
    assert tokens["user"]["email"] == claims["email"]
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {tokens['access_token']}"}).status_code == 200

    # Returning user logs in directly without creating a duplicate account.
    state2, nonce2 = _start_oauth(client)
    google_idp.set_claims(sub=claims["sub"], email=claims["email"], nonce=nonce2)
    cb2 = client.get(f"/api/auth/google/callback?code=auth-code-123&state={state2}", follow_redirects=False)
    assert cb2.status_code == 302
    assert cb2.headers["location"] == "http://localhost:3000/login?google=complete"
    assert db.query(User).filter(User.email == claims["email"]).count() == 1


def test_google_callback_rejects_bad_nonce_or_unverified_email(client, google_idp):
    state, _nonce = _start_oauth(client)
    google_idp.set_claims(nonce="wrong-nonce")
    cb = client.get(f"/api/auth/google/callback?code=auth-code-123&state={state}", follow_redirects=False)
    assert cb.status_code == 302
    assert cb.headers["location"] == "http://localhost:3000/login?google_error=failed"

    state2, nonce2 = _start_oauth(client)
    google_idp.set_claims(nonce=nonce2, email_verified=False)
    cb2 = client.get(f"/api/auth/google/callback?code=auth-code-123&state={state2}", follow_redirects=False)
    assert cb2.status_code == 302
    assert cb2.headers["location"] == "http://localhost:3000/login?google_error=failed"


def test_google_existing_email_requires_leo_password_before_linking(client, db, google_idp):
    email = f"existing-{uuid.uuid4().hex[:8]}@example.com"
    reg = client.post(
        "/api/auth/register",
        json={"email": email, "password": "LeoPassword123!", "full_name": "Existing User"},
    )
    assert reg.status_code == 201

    state, nonce = _start_oauth(client)
    claims = google_idp.set_claims(email=email, nonce=nonce)
    cb = client.get(f"/api/auth/google/callback?code=auth-code-123&state={state}", follow_redirects=False)
    assert cb.status_code == 302
    assert cb.headers["location"] == "http://localhost:3000/login?google=link"

    # Must not be linked yet.
    assert db.query(UserAuthAccount).filter(UserAuthAccount.provider_user_id == claims["sub"]).one_or_none() is None
    assert client.post("/api/auth/google/session").status_code == 401

    pending = client.get("/api/auth/google/pending")
    assert pending.status_code == 200
    assert pending.json() == {"email": email}

    wrong = client.post("/api/auth/google/link", json={"password": "WrongPassword!"})
    assert wrong.status_code == 401
    assert db.query(UserAuthAccount).filter(UserAuthAccount.provider_user_id == claims["sub"]).one_or_none() is None

    linked = client.post("/api/auth/google/link", json={"password": "LeoPassword123!"})
    assert linked.status_code == 200, linked.text
    assert linked.json()["user"]["email"] == email
    assert db.query(UserAuthAccount).filter(UserAuthAccount.provider_user_id == claims["sub"]).one_or_none() is not None

    # Email login still works after linking.
    email_login = client.post("/api/auth/login", json={"email": email, "password": "LeoPassword123!"})
    assert email_login.status_code == 200


def test_passwordless_google_account_cannot_replace_email(client, db, google_idp):
    state, nonce = _start_oauth(client)
    claims = google_idp.set_claims(nonce=nonce)
    client.get(f"/api/auth/google/callback?code=auth-code-123&state={state}", follow_redirects=False)
    tokens = client.post("/api/auth/google/session").json()
    assert tokens["user"]["has_password"] is False
    headers = {"Authorization": f"Bearer {tokens['access_token']}"}

    other = f"other-{uuid.uuid4().hex[:8]}@example.com"
    for email in (other, claims["email"]):
        response = client.post("/api/auth/credentials", headers=headers, json={"email": email, "password": "password123"})
        assert response.status_code == 409
        assert client.post("/api/auth/login", json={"email": email, "password": "password123"}).status_code == 401

    user = db.get(User, uuid.UUID(tokens["user"]["id"]))
    assert user.email == claims["email"]
    assert user.password_hash is None
