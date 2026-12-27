import re
from datetime import UTC, datetime
from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.deps import get_current_user
from app.models import DashboardPreference, Document, Library, Thought, User
from app.schemas import DashboardOut, DashboardUpdate, RecentViewIn
from app.services.permissions import can_access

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


VIEW_MODELS = {"libraries": Library, "thoughts": Thought, "knowledge": Thought, "documents": Document}
VIEW_PATH = re.compile(r"^/(libraries|thoughts|knowledge|documents)/([0-9a-fA-F-]{36})")


def _view_visible(db: Session, user: User, view: dict) -> bool:
    match = VIEW_PATH.match(str(view.get("href", "")))
    if match is None:
        return True
    try:
        item = db.get(VIEW_MODELS[match.group(1)], UUID(match.group(2)))
    except ValueError:
        return True
    return item is None or can_access(db, user, item)


def _out(db: Session, user: User, prefs: DashboardPreference) -> DashboardOut:
    out = DashboardOut.model_validate(prefs)
    out.recent_views = [view for view in out.recent_views if isinstance(view, dict) and _view_visible(db, user, view)]
    return out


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
def get_dashboard(db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> DashboardOut:
    return _out(db, user, _prefs(db, user))


@router.patch("", response_model=DashboardOut)
def update_dashboard(
    payload: DashboardUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> DashboardOut:
    prefs = _prefs(db, user)
    data = payload.model_dump(exclude_unset=True)
    for key, value in data.items():
        setattr(prefs, key, value)
    prefs.updated_at = datetime.now(UTC)
    db.commit()
    db.refresh(prefs)
    return _out(db, user, prefs)


@router.post("/recent", response_model=DashboardOut)
def remember_recent(
    payload: RecentViewIn,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> DashboardOut:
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
    return _out(db, user, prefs)
