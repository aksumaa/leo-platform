"""Google sign-in for the admin. Shares the user callback URL but never touches LEO users."""

import hmac
import secrets
from datetime import timedelta
from urllib.parse import urlparse

from fastapi import Request, Response
from fastapi.responses import RedirectResponse
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.services import admin_auth, rate_limit
from app.services.admin_auth import AdminError
from app.services.google_oauth import GoogleOAuthError, build_authorization_url

STATE_PREFIX = "admin."
STATE_TYPE = "google_admin"
STATE_TTL = timedelta(minutes=10)
STATE_COOKIE = "leo_admin_state"
SESSION_COOKIE = "leo_admin_session"
CSRF_HEADER = "x-leo-admin"


def available() -> bool:
    cfg = get_settings()
    return bool(admin_auth.admin_configured() and cfg.google_oauth_configured and cfg.google_redirect_uri)


def _url(query: str = "") -> str:
    return (get_settings().app_public_url.strip().rstrip("/") or "http://localhost:3000") + "/admin" + query


def _denied() -> RedirectResponse:
    response = RedirectResponse(_url("?google=denied"), status_code=302)
    response.headers["Cache-Control"] = "no-store"
    response.delete_cookie(STATE_COOKIE, path="/api")
    return response


def _set_cookie(response: Response, name: str, value: str, ttl: timedelta, samesite: str) -> None:
    from app.api import auth

    response.set_cookie(
        name,
        value,
        max_age=int(ttl.total_seconds()),
        httponly=True,
        samesite=samesite,
        secure=auth._cookie_secure(get_settings()),
        path="/api",
    )


def start(request: Request, db: Session) -> RedirectResponse:
    from app.api import auth

    admin_auth.require_configured()
    if not available():
        return _denied()
    if rate_limit.hit(db, f"admin-google:{rate_limit.client_ip(request)}", 20, timedelta(minutes=15)):
        return _denied()
    cfg = get_settings()
    state, nonce = STATE_PREFIX + secrets.token_urlsafe(32), secrets.token_urlsafe(32)
    # The server keeps the state so it works once; the cookie ties it to this browser.
    rate_limit.hit(db, f"admin-state:{state}", 1, STATE_TTL)
    response = RedirectResponse(
        build_authorization_url(cfg.google_client_id, cfg.google_redirect_uri, state, nonce), status_code=302
    )
    response.headers["Cache-Control"] = "no-store"
    cookie = auth._encode_oauth_cookie(cfg, {"type": STATE_TYPE, "state": state, "nonce": nonce}, STATE_TTL)
    _set_cookie(response, STATE_COOKIE, cookie, STATE_TTL, "lax")
    return response


def finish(request: Request, db: Session, code: str | None, state: str | None, error: str | None):
    """Handle the shared Google callback for admin sign-ins. Return None for every other flow."""
    if not state or not state.startswith(STATE_PREFIX):
        return None
    from app.api import auth

    if not available():
        return _denied()
    cfg = get_settings()
    try:
        pending = auth._decode_oauth_cookie(cfg, request.cookies.get(STATE_COOKIE), STATE_TYPE)
    except ValueError:
        return _denied()
    if not hmac.compare_digest(str(pending.get("state", "")).encode(), state.encode()):
        return _denied()
    if not rate_limit.consume(db, f"admin-state:{state}") or error or not code:
        return _denied()
    try:
        tokens = auth.exchange_code(code, cfg.google_client_id, cfg.google_client_secret, cfg.google_redirect_uri)
        # verify_id_token rejects unverified email addresses.
        identity = auth.verify_id_token(
            tokens["id_token"], client_id=cfg.google_client_id, expected_nonce=pending["nonce"]
        )
        email = identity["email"]
    except GoogleOAuthError:
        email = None
    token = admin_auth.google_login(db, email)
    if token is None:
        return _denied()
    response = RedirectResponse(_url(), status_code=302)
    response.headers["Cache-Control"] = "no-store"
    response.delete_cookie(STATE_COOKIE, path="/api")
    _set_cookie(response, SESSION_COOKIE, token, admin_auth.GOOGLE_SESSION, "lax")
    return response


def _same_site(request: Request) -> bool:
    # Other sites cannot send this custom header without passing a CORS preflight.
    if request.headers.get(CSRF_HEADER) != "1":
        return False
    origin = request.headers.get("origin")
    if not origin:
        return True
    origin = origin.rstrip("/")
    return origin in get_settings().cors_origin_list or urlparse(origin).netloc == request.headers.get("host")


def cookie_session(request: Request, db: Session):
    token = request.cookies.get(SESSION_COOKIE)
    if not token:
        return None
    if not _same_site(request):
        raise AdminError(403, "admin_csrf", "Request refused")
    return admin_auth.find_cookie_session(db, token)


def signed_in(request: Request, db: Session) -> bool:
    try:
        return cookie_session(request, db) is not None
    except AdminError:
        return False
