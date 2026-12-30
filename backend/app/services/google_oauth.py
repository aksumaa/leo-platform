"""Server-side Google OAuth 2.0 authorization code exchange and ID token verification."""

import hmac
import time
from urllib.parse import urlencode

import httpx
from jose import JWTError, jwt

GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"
GOOGLE_JWKS_URL = "https://www.googleapis.com/oauth2/v3/certs"
GOOGLE_ISSUERS = ("https://accounts.google.com", "accounts.google.com")
JWKS_TTL_SECONDS = 3600

_jwks_cache: tuple[float, dict] | None = None


class GoogleOAuthError(RuntimeError):
    pass


def build_authorization_url(client_id: str, redirect_uri: str, state: str, nonce: str) -> str:
    query = urlencode(
        {
            "client_id": client_id,
            "redirect_uri": redirect_uri,
            "response_type": "code",
            "scope": "openid email profile",
            "state": state,
            "nonce": nonce,
            "prompt": "select_account",
        }
    )
    return f"{GOOGLE_AUTH_URL}?{query}"


def exchange_code(code: str, client_id: str, client_secret: str, redirect_uri: str) -> dict:
    try:
        response = httpx.post(
            GOOGLE_TOKEN_URL,
            data={
                "code": code,
                "client_id": client_id,
                "client_secret": client_secret,
                "redirect_uri": redirect_uri,
                "grant_type": "authorization_code",
            },
            timeout=15,
        )
    except httpx.HTTPError as exc:
        raise GoogleOAuthError(f"Token exchange failed: {type(exc).__name__}") from None
    if response.status_code >= 400:
        raise GoogleOAuthError(f"Token exchange returned {response.status_code}")
    try:
        payload = response.json()
    except ValueError as exc:
        raise GoogleOAuthError("Invalid token response") from exc
    if not isinstance(payload, dict) or not isinstance(payload.get("id_token"), str):
        raise GoogleOAuthError("Missing id_token in token response")
    return payload


def fetch_jwks() -> dict:
    global _jwks_cache
    now = time.monotonic()
    if _jwks_cache and now - _jwks_cache[0] < JWKS_TTL_SECONDS:
        return _jwks_cache[1]
    try:
        response = httpx.get(GOOGLE_JWKS_URL, timeout=10)
    except httpx.HTTPError as exc:
        raise GoogleOAuthError(f"JWKS fetch failed: {type(exc).__name__}") from None
    if response.status_code >= 400:
        raise GoogleOAuthError(f"JWKS fetch returned {response.status_code}")
    try:
        payload = response.json()
    except ValueError as exc:
        raise GoogleOAuthError("Invalid JWKS response") from exc
    if not isinstance(payload, dict) or not isinstance(payload.get("keys"), list):
        raise GoogleOAuthError("Malformed JWKS payload")
    _jwks_cache = (now, payload)
    return payload


def verify_id_token(id_token: str, *, client_id: str, expected_nonce: str, jwks: dict | None = None) -> dict:
    keys = jwks if jwks is not None else fetch_jwks()
    try:
        claims = jwt.decode(
            id_token,
            keys,
            algorithms=["RS256"],
            audience=client_id,
            options={"verify_iss": False},
        )
    except JWTError as exc:
        raise GoogleOAuthError("Invalid Google ID token") from exc

    issuer = claims.get("iss")
    if issuer not in GOOGLE_ISSUERS:
        raise GoogleOAuthError("Invalid Google ID token issuer")

    nonce = claims.get("nonce")
    if not isinstance(nonce, str) or not hmac.compare_digest(nonce, expected_nonce):
        raise GoogleOAuthError("Invalid Google ID token nonce")

    if claims.get("email_verified") is not True:
        raise GoogleOAuthError("Google email is not verified")

    sub = claims.get("sub")
    email = claims.get("email")
    if not isinstance(sub, str) or not sub or not isinstance(email, str) or not email:
        raise GoogleOAuthError("Missing Google account identity")

    name = claims.get("name")
    picture = claims.get("picture")
    return {
        "sub": sub,
        "email": email.strip().lower(),
        "name": name.strip() if isinstance(name, str) and name.strip() else "",
        "picture": picture.strip() if isinstance(picture, str) and picture.strip() else None,
    }
