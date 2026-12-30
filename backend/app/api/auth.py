from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, status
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
from app.models import DashboardPreference, Library, RefreshToken, User
from app.schemas import (
    CredentialsRequest,
    ForgotPasswordRequest,
    LoginRequest,
    OnboardingCompleteRequest,
    RefreshRequest,
    RegisterRequest,
    ResetPasswordRequest,
    TokenResponse,
    UserOut,
    UserUpdate,
)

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
def login(payload: LoginRequest, db: Session = Depends(get_db)) -> TokenResponse:
    user = db.query(User).filter(User.email == payload.email.lower()).one_or_none()
    if user is None or not user.password_hash or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password")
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
    if user.email and user.password_hash:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="This account already has an email and password")
    email = payload.email.lower()
    taken = db.query(User).filter(User.email == email, User.id != user.id).one_or_none()
    if taken is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="An account with this email already exists")
    user.email = email
    user.password_hash = hash_password(payload.password)
    try:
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
def forgot_password(_payload: ForgotPasswordRequest) -> dict:
    raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=PASSWORD_RESET_UNAVAILABLE)


@router.post("/reset-password")
def reset_password(_payload: ResetPasswordRequest) -> dict:
    raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=PASSWORD_RESET_UNAVAILABLE)


@router.get("/google")
def google_start() -> dict:
    if not settings.google_oauth_configured:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Google OAuth is prepared but not configured",
        )
    return {
        "authorization_url": (
            "https://accounts.google.com/o/oauth2/v2/auth"
            f"?client_id={settings.google_client_id}"
            f"&redirect_uri={settings.google_redirect_uri}"
            "&response_type=code&scope=openid%20email%20profile"
        )
    }


@router.post("/google")
def google_callback() -> dict:
    raise HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail="Google OAuth callback is prepared and waits for client credentials",
    )
