"""Password reset and the signed-in account's security settings."""

import hmac
import secrets
from datetime import UTC, datetime, timedelta
from typing import Literal
from urllib.parse import urlencode
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Depends, Request, Response
from fastapi.responses import JSONResponse, RedirectResponse
from fastapi.routing import APIRoute
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_db
from app.core.security import hash_token, verify_password
from app.deps import get_current_user
from app.models import RefreshToken, User
from app.schemas import ResetPasswordRequest, TokenResponse
from app.services import account, google_oauth, mailer, rate_limit
from app.services.account import AccountError

RESET_REQUESTED = "If that account exists, a reset link has been sent."
PROOF_COOKIE = "leo_reauth"
ATTEMPTS = 10
ATTEMPT_WINDOW = timedelta(minutes=15)
Language = Literal["en", "ru", "uz"]


def _error(exc: AccountError) -> JSONResponse:
    headers = {"Retry-After": str(exc.retry_after)} if exc.retry_after else None
    return JSONResponse({"detail": exc.detail, "code": exc.code}, status_code=exc.status_code, headers=headers)


class _Route(APIRoute):
    """Render account errors as {detail, code}."""

    def get_route_handler(self):
        handler = super().get_route_handler()

        async def wrapped(request: Request) -> Response:
            try:
                return await handler(request)
            except AccountError as exc:
                return _error(exc)

        return wrapped


router = APIRouter(tags=["account"], route_class=_Route)


class CodeRequest(BaseModel):
    method: Literal["email", "telegram"]
    language: Language | None = None


class GoogleReauthRequest(BaseModel):
    action: Literal["password", "delete"] = "password"


class Proof(BaseModel):
    code: str | None = Field(default=None, max_length=12)


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=8, max_length=128)
    refresh_token: str | None = Field(default=None, max_length=200)


class SetPasswordRequest(Proof):
    new_password: str = Field(min_length=8, max_length=128)
    refresh_token: str | None = Field(default=None, max_length=200)


class DeleteAccountRequest(Proof):
    password: str | None = Field(default=None, max_length=128)
    confirm_shared: bool = False


def _require_mail() -> None:
    if not mailer.configured():
        raise AccountError(503, "reset_unavailable", "Password reset is not available yet.")


def _limit_attempts(db: Session, user: User) -> None:
    account.limit(db, f"reauth:{user.id}", ATTEMPTS, ATTEMPT_WINDOW)
    account.limit(db, f"reauth-day:{user.id}", 30, timedelta(days=1))


def _check_password(db: Session, user: User, password: str | None) -> None:
    if not password or not user.password_hash or not verify_password(password, user.password_hash):
        db.rollback()
        # 400, because the client treats 401 as an expired session.
        raise AccountError(400, "invalid_password", "Incorrect password")


def _remembered(db: Session, user: User, refresh_token: str | None) -> bool:
    if not refresh_token:
        return True
    token = (
        db.query(RefreshToken)
        .filter(RefreshToken.token_hash == hash_token(refresh_token), RefreshToken.user_id == user.id)
        .one_or_none()
    )
    return token is None or token.expires_at - datetime.now(UTC) > timedelta(days=1)


def _replace_password(db: Session, user: User, password: str, refresh_token: str | None) -> TokenResponse:
    from app.api.auth import _issue_tokens

    remember = _remembered(db, user, refresh_token)
    account.set_password(db, user, password)
    rate_limit.clear(db, f"reauth:{user.id}")
    rate_limit.clear(db, f"reauth-day:{user.id}")
    db.commit()
    return _issue_tokens(db, user, remember=remember)


def forgot_password(email: str, language: str | None, request: Request, background: BackgroundTasks, db: Session) -> Response:
    email = email.lower()
    try:
        _require_mail()
        # Both limits apply before any lookup, so they answer the same for unknown addresses.
        account.limit(db, f"forgot-ip:{rate_limit.client_ip(request)}", 10, timedelta(hours=1))
        account.limit(db, f"forgot-email:{email}", 3, timedelta(hours=1))
    except AccountError as exc:
        return _error(exc)
    background.add_task(account.deliver_reset, db.get_bind(), email, language)
    return JSONResponse({"detail": RESET_REQUESTED})


def reset_password(payload: ResetPasswordRequest, request: Request, db: Session) -> Response:
    try:
        _require_mail()
        account.limit(db, f"reset-ip:{rate_limit.client_ip(request)}", 20, ATTEMPT_WINDOW)
        account.reset_password(db, payload.token, payload.password)
    except AccountError as exc:
        return _error(exc)
    return JSONResponse({"detail": "Password updated"})


@router.get("/account/security")
def security(request: Request, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> dict:
    return {
        "email": user.email,
        "has_password": bool(user.password_hash),
        "methods": account.reauth_methods(db, user),
        "google_confirmed": not user.password_hash
        and account.has_google_proof(db, user.id, request.cookies.get(PROOF_COOKIE)),
    }


@router.get("/account/deletion")
def deletion_preview(db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> dict:
    return account.shared_impact(db, user)


@router.post("/account/reauth/code")
def request_code(payload: CodeRequest, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> dict:
    account.send_code(db, user, payload.method, payload.language)
    return {"expires_in": int(account.REAUTH_TTL.total_seconds())}


@router.post("/account/reauth/google")
def start_google(
    payload: GoogleReauthRequest,
    response: Response,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    from app.api import auth

    if "google" not in account.reauth_methods(db, user):
        raise AccountError(400, "reauth_unavailable", "This confirmation method is not available")
    cfg = get_settings()
    state, nonce = secrets.token_urlsafe(32), secrets.token_urlsafe(32)
    cookie = auth._encode_oauth_cookie(
        cfg,
        {"type": "google_reauth", "state": state, "nonce": nonce, "user_id": str(user.id), "action": payload.action},
        auth.OAUTH_STATE_TTL,
    )
    response.set_cookie(
        auth.OAUTH_STATE_COOKIE,
        cookie,
        max_age=int(auth.OAUTH_STATE_TTL.total_seconds()),
        httponly=True,
        samesite="lax",
        secure=auth._cookie_secure(cfg),
        path="/api",
    )
    url = google_oauth.build_authorization_url(cfg.google_client_id, cfg.google_redirect_uri, state, nonce)
    if user.email:
        url += "&" + urlencode({"login_hint": user.email})
    return {"url": url}


def finish_google(request: Request, db: Session, code: str | None, state: str | None, error: str | None):
    """Handle the shared Google callback when it belongs to a re-authentication. Otherwise return None."""
    from app.api import auth

    cfg = get_settings()
    try:
        pending = auth._decode_oauth_cookie(cfg, request.cookies.get(auth.OAUTH_STATE_COOKIE), "google_reauth")
        user_id = UUID(pending["user_id"])
    except (ValueError, KeyError):
        return None

    proof, result = None, "failed"
    if error:
        result = "cancelled"
    elif code and state and hmac.compare_digest(pending["state"].encode(), state.encode()):
        try:
            tokens = auth.exchange_code(code, cfg.google_client_id, cfg.google_client_secret, cfg.google_redirect_uri)
            identity = auth.verify_id_token(
                tokens["id_token"], client_id=cfg.google_client_id, expected_nonce=pending["nonce"]
            )
            proof = account.store_google_proof(db, user_id, identity["sub"])
            result = "ok" if proof else "mismatch"
        except google_oauth.GoogleOAuthError:
            result = "failed"

    query = urlencode({"reauth": result, "for": pending.get("action", "password")})
    response = RedirectResponse(account.public_url(f"/settings?{query}"), status_code=302)
    response.delete_cookie(auth.OAUTH_STATE_COOKIE, path="/api")
    if proof:
        response.set_cookie(
            PROOF_COOKIE,
            proof,
            max_age=int(account.REAUTH_TTL.total_seconds()),
            httponly=True,
            samesite="lax",
            secure=auth._cookie_secure(cfg),
            path="/api",
        )
    return response


@router.post("/account/password/change", response_model=TokenResponse)
def change_password(
    payload: ChangePasswordRequest, db: Session = Depends(get_db), user: User = Depends(get_current_user)
) -> TokenResponse:
    if not user.password_hash:
        raise AccountError(409, "no_password", "This account has no password yet")
    _limit_attempts(db, user)
    user = account.lock_user(db, user.id)
    _check_password(db, user, payload.current_password)
    if payload.current_password == payload.new_password:
        db.rollback()
        raise AccountError(400, "same_password", "Choose a password different from the current one")
    return _replace_password(db, user, payload.new_password, payload.refresh_token)


@router.post("/account/password/set", response_model=TokenResponse)
def set_password(
    payload: SetPasswordRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> TokenResponse:
    if user.password_hash:
        raise AccountError(409, "has_password", "This account already has a password")
    if not user.email:
        raise AccountError(409, "no_email", "Add an email to this account first")
    _limit_attempts(db, user)
    user = account.lock_user(db, user.id)
    if user.password_hash:
        db.rollback()
        raise AccountError(409, "has_password", "This account already has a password")
    account.consume_proof(db, user, payload.code, request.cookies.get(PROOF_COOKIE))
    tokens = _replace_password(db, user, payload.new_password, payload.refresh_token)
    response.delete_cookie(PROOF_COOKIE, path="/api")
    return tokens


@router.post("/account/delete", status_code=204)
def delete_account(
    payload: DeleteAccountRequest,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> Response:
    impact = account.shared_impact(db, user)
    if (impact["owned"] or impact["joined"]) and not payload.confirm_shared:
        raise AccountError(409, "confirm_shared", "Confirm what happens to shared libraries")
    _limit_attempts(db, user)
    user = account.lock_user(db, user.id)
    if user.password_hash:
        _check_password(db, user, payload.password)
    else:
        account.consume_proof(db, user, payload.code, request.cookies.get(PROOF_COOKIE))
    account.delete_account(db, user)
    response = Response(status_code=204)
    response.delete_cookie(PROOF_COOKIE, path="/api")
    return response