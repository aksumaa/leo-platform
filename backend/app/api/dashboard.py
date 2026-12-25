from datetime import UTC, datetime

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.deps import get_current_user
from app.models import DashboardPreference, User
from app.schemas import DashboardOut, DashboardUpdate, RecentViewIn

router = APIRouter(prefix="/dashboard", tags=["dashboard"])

DEFAULT_WIDGETS = [
    "welcome",
    "capture",
    "recent",
    "libraries",
    "continue",
    "learning",
    "assistant",
]


def _prefs(db: Session, user: User) -> DashboardPreference:
    prefs = db.get(DashboardPreference, user.id)
    if prefs is None:
        prefs = DashboardPreference(
            user_id=user.id,
            layout_preferences={"density": "comfortable"},
            visible_widgets=list(DEFAULT_WIDGETS),
            recent_views=[],
        )
        db.add(prefs)
        db.commit()
        db.refresh(prefs)
    if not prefs.visible_widgets:
        prefs.visible_widgets = list(DEFAULT_WIDGETS)
        db.commit()
        db.refresh(prefs)
    return prefs


@router.get("", response_model=DashboardOut)
def get_dashboard(db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> DashboardPreference:
    return _prefs(db, user)


@router.patch("", response_model=DashboardOut)
def update_dashboard(
    payload: DashboardUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> DashboardPreference:
    prefs = _prefs(db, user)
    data = payload.model_dump(exclude_unset=True)
    for key, value in data.items():
        setattr(prefs, key, value)
    prefs.updated_at = datetime.now(UTC)
    db.commit()
    db.refresh(prefs)
    return prefs


@router.post("/recent", response_model=DashboardOut)
def remember_recent(
    payload: RecentViewIn,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> DashboardPreference:
    prefs = _prefs(db, user)
    entry = {
        "href": payload.href,
        "title": payload.title,
        "kind": payload.kind,
        "at": datetime.now(UTC).isoformat(),
    }
    current = [item for item in (prefs.recent_views or []) if item.get("href") != payload.href]
    prefs.recent_views = [entry, *current][:12]
    prefs.updated_at = datetime.now(UTC)
    db.commit()
    db.refresh(prefs)
    return prefs
