import hmac
import secrets
from datetime import UTC, datetime, timedelta
from urllib.parse import urlencode
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request, Response, status
from fastapi.responses import RedirectResponse
from jose import JWTError, jwt
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_db
from app.core.security import (
    create_access_token,
    create_refresh_token,
    hash_password,
    hash_token,
    verify_password,
)
from app.deps import get_current_user
from app.models import DashboardPreference, Library, RefreshToken, User, UserAuthAccount
from app.schemas import (
    CredentialsRequest,
    ForgotPasswordRequest,
    GoogleLinkRequest,
    LoginRequest,
    OnboardingCompleteRequest,
    RefreshRequest,
    RegisterRequest,
    ResetPasswordRequest,
    TelegramMiniAppAuthRequest,
    TokenResponse,
    UserOut,
    UserUpdate,
)
from app.services import login_limit
from app.services.google_oauth import GoogleOAuthError, build_authorization_url, exchange_code, verify_id_token
from app.services.telegram import verify_init_data

router = APIRouter(prefix="/auth", tags=["auth"])
settings = get_settings()

PASSWORD_RESET_UNAVAILABLE = "Password reset is not available yet."
PURPOSE_LIBRARIES = {
    "memories": [("Memories", "personal", "heart")],
    "study": [("Study group", "learning", "book")],
}
PURPOSE_LIBRARIES["both"] = PURPOSE_LIBRARIES["memories"] + PURPOSE_LIBRARIES["study"]


def user_out(user: User) -> UserOut:
    return UserOut.from_user(user)


def _issue_tokens(db: Session, user: User, remember: bool = True) -> TokenResponse:
    if user.blocked_at is not None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account blocked")
    user.last_active_at = datetime.now(UTC)
    from app.services import coins

    coins.sync(db, user, check_identities=True)
    access = create_access_token(user.id)
    raw, token_hash, expires = create_refresh_token(settings.refresh_token_days if remember else 1)
    db.add(RefreshToken(user_id=user.id, token_hash=token_hash, expires_at=expires))
    db.commit()
    db.refresh(user)
    return TokenResponse(access_token=access, refresh_token=raw, user=user_out(user))


def _ensure_dashboard(db: Session, user: User) -> None:
    if db.get(DashboardPreference, user.id) is None:
        db.add(
            DashboardPreference(
                user_id=user.id,
                layout_preferences={"density": "comfortable"},
                visible_widgets=[
                    "welcome",
                    "capture",
                    "recent",
                    "libraries",
                    "continue",
                    "learning",
                    "assistant",
                ],
                recent_views=[],
            )
        )


def _add_user(db: Session, user: User) -> None:
    db.add(user)
    db.flush()
    db.add(Library(user_id=user.id, name="Inbox", description="Unsorted captures", icon="inbox", kind="inbox"))
    _ensure_dashboard(db, user)


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, db: Session = Depends(get_db)) -> TokenResponse:
    email = payload.email.lower()
    if db.query(User).filter(User.email == email).one_or_none():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="An account with this email already exists")
    user = User(
        email=email,
        password_hash=hash_password(payload.password),
        full_name=payload.full_name.strip(),
        onboarding_step=1,
        onboarding_preferences={},
    )
    _add_user(db, user)
    db.commit()
    db.refresh(user)
    return _issue_tokens(db, user)


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, request: Request, db: Session = Depends(get_db)) -> TokenResponse:
    # Counted before the lookup, so unknown addresses are limited the same way.
    login_limit.check(db, request, payload.email)
    user = db.query(User).filter(User.email == payload.email.lower()).one_or_none()
    if user is None or not user.password_hash or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password")
    login_limit.succeeded(db, request, payload.email)
    _ensure_dashboard(db, user)
    db.commit()
    return _issue_tokens(db, user, remember=payload.remember)


@router.post("/refresh", response_model=TokenResponse)
def refresh(payload: RefreshRequest, db: Session = Depends(get_db)) -> TokenResponse:
    token = db.query(RefreshToken).filter(RefreshToken.token_hash == hash_token(payload.refresh_token)).one_or_none()
    now = datetime.now(UTC)
    if token is None or token.revoked_at is not None or token.expires_at < now:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid refresh token")
    token.revoked_at = now
    user = db.get(User, token.user_id)
    if user is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid refresh token")
    db.commit()
    remaining_days = max(1, (token.expires_at - now).days or 1)
    return _issue_tokens(db, user, remember=remaining_days > 1)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(payload: RefreshRequest, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> None:
    token = (
        db.query(RefreshToken)
        .filter(RefreshToken.token_hash == hash_token(payload.refresh_token), RefreshToken.user_id == user.id)
        .one_or_none()
    )
    if token and token.revoked_at is None:
        token.revoked_at = datetime.now(UTC)
        db.commit()


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(get_current_user)) -> UserOut:
    return user_out(user)


@router.patch("/me", response_model=UserOut)
def update_me(payload: UserUpdate, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> UserOut:
    data = payload.model_dump(exclude_unset=True)
    if "display_name" in data and "full_name" not in data:
        data["full_name"] = data.pop("display_name")
    else:
        data.pop("display_name", None)
    if "avatar_url" in data and "avatar" not in data:
        data["avatar"] = data.pop("avatar_url")
    else:
        data.pop("avatar_url", None)
    if "onboarding_completed" in data and "onboarding_complete" not in data:
        data["onboarding_complete"] = data.pop("onboarding_completed")
    else:
        data.pop("onboarding_completed", None)
    if data.get("preferred_language") not in (None, "en", "ru", "uz"):
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Unsupported language")
    if data.get("theme") not in (None, "light", "dark"):
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Unsupported theme")
    if data.get("purpose") is None:
        data.pop("purpose", None)
    for key, value in data.items():
        setattr(user, key, value)
    db.commit()
    db.refresh(user)
    return user_out(user)


@router.post("/credentials", response_model=UserOut)
def add_credentials(
    payload: CredentialsRequest, db: Session = Depends(get_db), user: User = Depends(get_current_user)
) -> UserOut:
    """Give a Telegram-only account an email and password for web sign-in."""
    user = db.query(User).filter(User.id == user.id).with_for_update().populate_existing().one()
    # Google accounts have an email but no password; they must not be able to replace it here.
    if user.email or user.password_hash or user.auth_accounts:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="This account already has an email")
    email = payload.email.lower()
    taken = db.query(User).filter(User.email == email, User.id != user.id).one_or_none()
    if taken is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="An account with this email already exists")
    user.email = email
    user.password_hash = hash_password(payload.password)
    from app.services import coins

    try:
        coins.claim_identities(db, user)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="An account with this email already exists") from None
    db.refresh(user)
    return user_out(user)


@router.post("/onboarding/complete", response_model=UserOut)
def complete_onboarding(
    payload: OnboardingCompleteRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> UserOut:
    if payload.preferred_language:
        if payload.preferred_language not in ("en", "ru", "uz"):
            raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Unsupported language")
        user.preferred_language = payload.preferred_language
    if payload.theme:
        if payload.theme not in ("light", "dark"):
            raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Unsupported theme")
        user.theme = payload.theme
    user.onboarding_preferences = payload.onboarding_preferences or user.onboarding_preferences or {}
    existing = {library.name.lower() for library in db.query(Library).filter(Library.user_id == user.id).all()}
    if payload.purpose:
        user.purpose = payload.purpose
        if not user.onboarding_complete:
            for name, kind, icon in PURPOSE_LIBRARIES[payload.purpose]:
                if name.lower() not in existing:
                    db.add(Library(user_id=user.id, name=name, kind=kind, icon=icon, visibility="private"))
                    existing.add(name.lower())
    for name in payload.libraries:
        clean = name.strip()
        if clean and clean.lower() not in existing:
            db.add(Library(user_id=user.id, name=clean, kind="personal", icon="library"))
            existing.add(clean.lower())
    user.onboarding_complete = True
    user.onboarding_step = 5
    _ensure_dashboard(db, user)
    db.commit()
    db.refresh(user)
    return user_out(user)


@router.post("/forgot-password")
def forgot_password(
    payload: ForgotPasswordRequest,
    request: Request,
    background: BackgroundTasks,
    db: Session = Depends(get_db),
) -> Response:
    from app.api import account

    return account.forgot_password(payload.email, payload.language, request, background, db)


@router.post("/reset-password")
def reset_password(payload: ResetPasswordRequest, request: Request, db: Session = Depends(get_db)) -> Response:
    from app.api import account

    return account.reset_password(payload, request, db)


OAUTH_STATE_COOKIE = "leo_google_state"
OAUTH_HANDOFF_COOKIE = "leo_google_handoff"
OAUTH_STATE_TTL = timedelta(minutes=10)
OAUTH_HANDOFF_TTL = timedelta(minutes=5)


def _cookie_secure(cfg) -> bool:
    return cfg.app_env == "production" or cfg.app_public_url.startswith("https://")


def _encode_oauth_cookie(cfg, payload: dict, ttl: timedelta) -> str:
    data = {**payload, "exp": datetime.now(UTC) + ttl}
    return jwt.encode(data, cfg.jwt_secret, algorithm=cfg.jwt_algorithm)


def _decode_oauth_cookie(cfg, raw: str | None, expected_type: str) -> dict:
    if not raw:
        raise ValueError("Missing OAuth cookie")
    try:
        payload = jwt.decode(raw, cfg.jwt_secret, algorithms=[cfg.jwt_algorithm])
    except JWTError as exc:
        raise ValueError("Invalid OAuth cookie") from exc
    if payload.get("type") != expected_type:
        raise ValueError("Unexpected OAuth cookie type")
    return payload


def _login_redirect(cfg, **params: str) -> RedirectResponse:
    base = cfg.app_public_url.strip().rstrip("/") or "http://localhost:3000"
    url = f"{base}/login?{urlencode(params)}" if params else f"{base}/login"
    return RedirectResponse(url=url, status_code=status.HTTP_302_FOUND)


@router.get("/google/start")
def google_start() -> RedirectResponse:
    cfg = get_settings()
    if not cfg.google_oauth_configured or not cfg.google_redirect_uri:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Google OAuth is not configured on this server",
        )
    state = secrets.token_urlsafe(32)
    nonce = secrets.token_urlsafe(32)
    token = _encode_oauth_cookie(cfg, {"type": "google_state", "state": state, "nonce": nonce}, OAUTH_STATE_TTL)
    response = RedirectResponse(
        url=build_authorization_url(cfg.google_client_id, cfg.google_redirect_uri, state, nonce),
        status_code=status.HTTP_302_FOUND,
    )
    response.set_cookie(
        key=OAUTH_STATE_COOKIE,
        value=token,
        max_age=int(OAUTH_STATE_TTL.total_seconds()),
        httponly=True,
        samesite="lax",
        secure=_cookie_secure(cfg),
        path="/api",
    )
    return response


@router.get("/google/callback")
def google_callback(
    request: Request,
    code: str | None = None,
    state: str | None = None,
    error: str | None = None,
    db: Session = Depends(get_db),
) -> RedirectResponse:
    from app.api import admin_google
    from app.api.account import finish_google

    admin = admin_google.finish(request, db, code, state, error)
    if admin is not None:
        return admin

    reauth = finish_google(request, db, code, state, error)
    if reauth is not None:
        return reauth
    cfg = get_settings()
    if not cfg.google_oauth_configured or not cfg.google_redirect_uri:
        resp = _login_redirect(cfg, google_error="unavailable")
        resp.delete_cookie(OAUTH_STATE_COOKIE, path="/api")
        return resp

    if error:
        resp = _login_redirect(cfg, google_error="cancelled" if error == "access_denied" else "failed")
        resp.delete_cookie(OAUTH_STATE_COOKIE, path="/api")
        return resp

    try:
        state_payload = _decode_oauth_cookie(cfg, request.cookies.get(OAUTH_STATE_COOKIE), "google_state")
    except ValueError:
        resp = _login_redirect(cfg, google_error="invalid_state")
        resp.delete_cookie(OAUTH_STATE_COOKIE, path="/api")
        return resp

    expected_state = state_payload.get("state")
    expected_nonce = state_payload.get("nonce")
    if (
        not isinstance(expected_state, str)
        or not isinstance(expected_nonce, str)
        or not state
        or not code
        or not hmac.compare_digest(expected_state, state)
    ):
        resp = _login_redirect(cfg, google_error="invalid_state")
        resp.delete_cookie(OAUTH_STATE_COOKIE, path="/api")
        return resp

    try:
        tokens = exchange_code(code, cfg.google_client_id, cfg.google_client_secret, cfg.google_redirect_uri)
        identity = verify_id_token(
            tokens["id_token"],
            client_id=cfg.google_client_id,
            expected_nonce=expected_nonce,
        )
    except GoogleOAuthError:
        resp = _login_redirect(cfg, google_error="failed")
        resp.delete_cookie(OAUTH_STATE_COOKIE, path="/api")
        return resp

    account = (
        db.query(UserAuthAccount)
        .filter(UserAuthAccount.provider == "google", UserAuthAccount.provider_user_id == identity["sub"])
        .one_or_none()
    )
    if account is not None:
        user = db.get(User, account.user_id)
        if user is None:
            resp = _login_redirect(cfg, google_error="failed")
            resp.delete_cookie(OAUTH_STATE_COOKIE, path="/api")
            return resp
        handoff = _encode_oauth_cookie(cfg, {"type": "google_login", "user_id": str(user.id)}, OAUTH_HANDOFF_TTL)
        resp = _login_redirect(cfg, google="complete")
    else:
        existing = db.query(User).filter(User.email == identity["email"]).one_or_none()
        if existing is not None:
            if not existing.password_hash:
                resp = _login_redirect(cfg, google_error="link_unavailable")
                resp.delete_cookie(OAUTH_STATE_COOKIE, path="/api")
                return resp
            handoff = _encode_oauth_cookie(
                cfg,
                {
                    "type": "google_link",
                    "user_id": str(existing.id),
                    "email": existing.email,
                    "sub": identity["sub"],
                },
                OAUTH_HANDOFF_TTL,
            )
            resp = _login_redirect(cfg, google="link")
        else:
            user = User(
                email=identity["email"],
                password_hash=None,
                full_name=identity["name"] or identity["email"].split("@")[0],
                avatar=identity["picture"],
                onboarding_step=1,
                onboarding_preferences={},
            )
            db.add(user)
            db.flush()
            db.add(
                Library(
                    user_id=user.id,
                    name="Inbox",
                    description="Unsorted captures",
                    icon="inbox",
                    kind="inbox",
                )
            )
            _ensure_dashboard(db, user)
            db.add(UserAuthAccount(user_id=user.id, provider="google", provider_user_id=identity["sub"]))
            from app.services import coins

            coins.claim_identities(db, user)
            db.commit()
            db.refresh(user)
            handoff = _encode_oauth_cookie(cfg, {"type": "google_login", "user_id": str(user.id)}, OAUTH_HANDOFF_TTL)
            resp = _login_redirect(cfg, google="complete")

    resp.delete_cookie(OAUTH_STATE_COOKIE, path="/api")
    resp.set_cookie(
        key=OAUTH_HANDOFF_COOKIE,
        value=handoff,
        max_age=int(OAUTH_HANDOFF_TTL.total_seconds()),
        httponly=True,
        samesite="lax",
        secure=_cookie_secure(cfg),
        path="/api",
    )
    return resp


@router.post("/google/session", response_model=TokenResponse)
def google_session(request: Request, response: Response, db: Session = Depends(get_db)) -> TokenResponse:
    cfg = get_settings()
    try:
        payload = _decode_oauth_cookie(cfg, request.cookies.get(OAUTH_HANDOFF_COOKIE), "google_login")
        user_id = UUID(str(payload.get("user_id", "")))
    except (ValueError, TypeError):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Google sign-in session expired") from None
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Google sign-in session expired")
    _ensure_dashboard(db, user)
    db.commit()
    response.delete_cookie(OAUTH_HANDOFF_COOKIE, path="/api")
    return _issue_tokens(db, user, remember=True)


@router.get("/google/pending")
def google_pending(request: Request) -> dict:
    cfg = get_settings()
    try:
        payload = _decode_oauth_cookie(cfg, request.cookies.get(OAUTH_HANDOFF_COOKIE), "google_link")
    except ValueError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Google link session expired") from None
    email = payload.get("email")
    if not isinstance(email, str) or not email:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Google link session expired")
    return {"email": email}


@router.post("/google/link", response_model=TokenResponse)
def google_link(
    body: GoogleLinkRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
) -> TokenResponse:
    cfg = get_settings()
    try:
        payload = _decode_oauth_cookie(cfg, request.cookies.get(OAUTH_HANDOFF_COOKIE), "google_link")
        user_id = UUID(str(payload.get("user_id", "")))
        sub = str(payload.get("sub", ""))
    except (ValueError, TypeError):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Google link session expired") from None
    if not sub:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Google link session expired")

    user = db.get(User, user_id)
    if user is not None:
        login_limit.check(db, request, user.email or str(user.id))
    if user is None or not user.password_hash or not verify_password(body.password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid password")
    login_limit.succeeded(db, request, user.email or str(user.id))
    if user.blocked_at is not None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account blocked")

    existing_account = (
        db.query(UserAuthAccount)
        .filter(UserAuthAccount.provider == "google", UserAuthAccount.provider_user_id == sub)
        .one_or_none()
    )
    if existing_account is None:
        db.add(UserAuthAccount(user_id=user.id, provider="google", provider_user_id=sub))
        from app.services import coins

        coins.claim_identities(db, user)
    elif existing_account.user_id != user.id:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="This Google account is already linked")
    _ensure_dashboard(db, user)
    db.commit()
    response.delete_cookie(OAUTH_HANDOFF_COOKIE, path="/api")
    return _issue_tokens(db, user, remember=True)


@router.post("/telegram", response_model=TokenResponse)
def telegram_mini_app_login(payload: TelegramMiniAppAuthRequest, db: Session = Depends(get_db)) -> TokenResponse:
    bot_token = get_settings().bot_token
    if not bot_token:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="Telegram is not configured on this server")
    try:
        tg_user = verify_init_data(payload.init_data, bot_token)
    except ValueError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid Telegram Mini App data") from None
    user = db.query(User).filter(User.telegram_id == tg_user["id"]).one_or_none()
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Telegram account is not linked to a LEO account")
    _ensure_dashboard(db, user)
    db.commit()
    return _issue_tokens(db, user, remember=True)
