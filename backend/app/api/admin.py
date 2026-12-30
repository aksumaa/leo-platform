"""Admin API. Returns account details and counts only: no passwords, tokens, or user content."""

from datetime import UTC, datetime, timedelta
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field
from sqlalchemy import case, func, or_, select, update
from sqlalchemy.orm import Session, aliased

from app.core.database import get_db
from app.models import (
    AdminAuditLog,
    AdminSession,
    AIConversation,
    AIMessage,
    Book,
    Document,
    KnowledgeLink,
    LearningItem,
    Library,
    LibraryReport,
    RefreshToken,
    Thought,
    UsageEvent,
    User,
    Vocabulary,
    Wallet,
)
from app.services import admin_auth, coins, monitoring
from app.services.metering import AI_FEATURES

router = APIRouter(prefix="/admin", tags=["admin"])
bearer = HTTPBearer(auto_error=False)
PAGE_SIZE = 25
RECENT = timedelta(days=30)


class AdminLogin(BaseModel):
    email: str = Field(max_length=320)
    password: str = Field(max_length=512)
    code: str = Field(max_length=16)


class PlanChange(BaseModel):
    plan: Literal["free", "pro"]


class BlockChange(BaseModel):
    blocked: bool


def require_admin(
    response: Response,
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
    db: Session = Depends(get_db),
) -> AdminSession:
    response.headers["Cache-Control"] = "no-store"
    return admin_auth.find_session(db, credentials.credentials if credentials else None)


@router.get("/status")
def status() -> dict:
    return {"configured": admin_auth.admin_configured()}


@router.post("/login")
def login(payload: AdminLogin, response: Response, db: Session = Depends(get_db)) -> dict:
    token, expires = admin_auth.login(db, payload.email, payload.password, payload.code)
    response.headers["Cache-Control"] = "no-store"
    return {"token": token, "expires_at": expires}


@router.post("/logout", status_code=204)
def logout(session: AdminSession = Depends(require_admin), db: Session = Depends(get_db)) -> None:
    db.delete(session)
    admin_auth.audit(db, "logout")
    db.commit()


def _is_pro():
    timed = select(Wallet.user_id).where(Wallet.user_id == User.id, Wallet.pro_until > func.now()).exists()
    return or_(User.plan == "pro", timed)


def _usage_columns():
    return (
        func.coalesce(func.sum(UsageEvent.audio_seconds), 0.0),
        func.coalesce(func.sum(UsageEvent.cost_usd), 0.0),
        func.count(case((UsageEvent.feature.in_(AI_FEATURES) & UsageEvent.cost_usd.is_(None), 1))),
    )


def _usage(row) -> dict:
    seconds, cost, unpriced = row
    return {
        "voice_minutes": round(float(seconds) / 60, 1),
        "ai_cost_usd": round(float(cost), 4),
        "unpriced_calls": unpriced,
    }


def _content_counts(db: Session, user_id: UUID | None = None) -> dict[str, int]:
    def count(model, *where) -> int:
        query = select(func.count()).select_from(model).where(*where)
        if user_id is not None:
            query = query.where(model.user_id == user_id)
        return db.scalar(query)

    messages = (
        select(func.count())
        .select_from(AIMessage)
        .join(AIConversation, AIConversation.id == AIMessage.conversation_id)
        .where(AIMessage.role == "user")
    )
    if user_id is not None:
        messages = messages.where(AIConversation.user_id == user_id)
    return {
        "notes": count(Thought),
        "voice_notes": count(Thought, Thought.content_type == "voice"),
        "libraries": count(Library, Library.kind != "inbox"),
        "books": count(Book),
        "learning": count(LearningItem),
        "vocabulary": count(Vocabulary),
        "assistant_messages": db.scalar(messages),
        "connections": count(KnowledgeLink),
    }


def _activity(db: Session, user_id: UUID | None = None) -> list[dict]:
    query = (
        select(
            UsageEvent.feature,
            func.count(),
            func.coalesce(func.sum(UsageEvent.input_tokens + UsageEvent.output_tokens), 0),
            func.coalesce(func.sum(UsageEvent.cost_usd), 0.0),
        )
        .group_by(UsageEvent.feature)
        .order_by(func.count().desc(), UsageEvent.feature)
    )
    if user_id is not None:
        query = query.where(UsageEvent.user_id == user_id)
    return [
        {"feature": feature, "count": count, "tokens": int(tokens), "ai_cost_usd": round(float(cost), 4)}
        for feature, count, tokens, cost in db.execute(query)
    ]


def _metered_since(db: Session):
    return db.scalar(select(func.min(UsageEvent.created_at)))


@router.get("/overview", dependencies=[Depends(require_admin)])
def overview(db: Session = Depends(get_db)) -> dict:
    now = datetime.now(UTC)
    week = now - timedelta(days=7)
    total, new, active, pro, blocked = db.execute(
        select(
            func.count(User.id),
            func.count(case((User.created_at >= week, 1))),
            func.count(case((User.last_active_at >= week, 1))),
            func.count(case((_is_pro(), 1))),
            func.count(User.blocked_at),
        )
    ).one()
    uploads, upload_bytes = db.execute(select(func.count(Document.id), func.coalesce(func.sum(Document.file_size), 0))).one()
    return {
        "users": {"total": total, "new_7d": new, "active_7d": active, "pro": pro, "blocked": blocked},
        "usage": _usage(db.execute(select(*_usage_columns())).one()),
        "usage_30d": _usage(db.execute(select(*_usage_columns()).where(UsageEvent.created_at >= now - RECENT)).one()),
        "uploads": uploads,
        "upload_bytes": int(upload_bytes),
        "content": _content_counts(db),
        "activity": _activity(db),
        "metered_since": _metered_since(db),
    }


def _user_rows(db: Session, users: list[User]) -> list[dict]:
    ids = [user.id for user in users]
    if not ids:
        return []
    usage = {
        row[0]: row[1:]
        for row in db.execute(
            select(UsageEvent.user_id, *_usage_columns()).where(UsageEvent.user_id.in_(ids)).group_by(UsageEvent.user_id)
        )
    }
    uploads = {
        row[0]: (row[1], int(row[2]))
        for row in db.execute(
            select(Document.user_id, func.count(Document.id), func.sum(Document.file_size))
            .where(Document.user_id.in_(ids))
            .group_by(Document.user_id)
        )
    }
    notes = dict(
        db.execute(
            select(Thought.user_id, func.count(Thought.id)).where(Thought.user_id.in_(ids)).group_by(Thought.user_id)
        ).all()
    )
    wallets = {w.user_id: w for w in db.query(Wallet).filter(Wallet.user_id.in_(ids)).populate_existing()}
    return [
        {
            "id": user.id,
            "email": user.email,
            "full_name": user.full_name,
            "language": user.preferred_language,
            "telegram_linked": user.telegram_id is not None,
            "created_at": user.created_at,
            "last_active_at": user.last_active_at,
            "plan": "pro" if coins.is_pro(user, wallets.get(user.id)) else "free",
            "coins": wallets[user.id].balance if user.id in wallets else 0,
            "blocked": user.blocked_at is not None,
            "notes": notes.get(user.id, 0),
            "uploads": uploads.get(user.id, (0, 0))[0],
            "upload_bytes": uploads.get(user.id, (0, 0))[1],
            **_usage(usage.get(user.id, (0, 0, 0))),
        }
        for user in users
    ]


@router.get("/users", dependencies=[Depends(require_admin)])
def list_users(
    q: str = Query(default="", max_length=200),
    show: Literal["all", "pro", "blocked"] = "all",
    sort: Literal["newest", "active", "cost"] = "newest",
    page: int = Query(default=1, ge=1, le=100_000),
    db: Session = Depends(get_db),
) -> dict:
    query = db.query(User)
    term = q.strip()
    if term:
        pattern = "%" + term.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"
        query = query.filter(or_(User.email.ilike(pattern, escape="\\"), User.full_name.ilike(pattern, escape="\\")))
    if show == "pro":
        query = query.filter(_is_pro())
    elif show == "blocked":
        query = query.filter(User.blocked_at.is_not(None))
    total = query.count()
    if sort == "active":
        query = query.order_by(User.last_active_at.desc().nulls_last())
    elif sort == "cost":
        cost = (
            select(func.coalesce(func.sum(UsageEvent.cost_usd), 0.0))
            .where(UsageEvent.user_id == User.id)
            .scalar_subquery()
        )
        query = query.order_by(cost.desc())
    users = query.order_by(User.created_at.desc(), User.id).offset((page - 1) * PAGE_SIZE).limit(PAGE_SIZE).all()
    return {"items": _user_rows(db, users), "total": total, "page": page, "page_size": PAGE_SIZE}


def _get_user(db: Session, user_id: UUID, lock: bool = False) -> User:
    query = db.query(User).filter(User.id == user_id)
    user = (query.with_for_update() if lock else query).one_or_none()
    if user is None:
        raise HTTPException(status_code=404, detail="User not found")
    return user


def _detail(db: Session, user: User) -> dict:
    recent = db.execute(
        select(*_usage_columns()).where(UsageEvent.user_id == user.id, UsageEvent.created_at >= datetime.now(UTC) - RECENT)
    ).one()
    return {
        **_user_rows(db, [user])[0],
        "usage_30d": _usage(recent),
        "content": _content_counts(db, user.id),
        "activity": _activity(db, user.id),
    }


@router.get("/users/{user_id}", dependencies=[Depends(require_admin)])
def get_user(user_id: UUID, db: Session = Depends(get_db)) -> dict:
    return _detail(db, _get_user(db, user_id))


@router.put("/users/{user_id}/plan", dependencies=[Depends(require_admin)])
def set_plan(user_id: UUID, payload: PlanChange, db: Session = Depends(get_db)) -> dict:
    coins.ensure_wallet(db, _get_user(db, user_id))
    user = _get_user(db, user_id, lock=True)
    wallet = db.query(Wallet).filter(Wallet.user_id == user.id).with_for_update().populate_existing().one()
    current = "pro" if coins.is_pro(user, wallet) else "free"
    if current != payload.plan:
        user.plan = payload.plan
        if payload.plan == "free":
            wallet.pro_until = None
        admin_auth.audit(db, "grant_pro" if payload.plan == "pro" else "remove_pro", user.id)
    db.commit()
    return _detail(db, user)


@router.put("/users/{user_id}/block", dependencies=[Depends(require_admin)])
def set_block(user_id: UUID, payload: BlockChange, db: Session = Depends(get_db)) -> dict:
    user = _get_user(db, user_id, lock=True)
    if (user.blocked_at is not None) != payload.blocked:
        now = datetime.now(UTC)
        user.blocked_at = now if payload.blocked else None
        if payload.blocked:
            db.execute(
                update(RefreshToken)
                .where(RefreshToken.user_id == user.id, RefreshToken.revoked_at.is_(None))
                .values(revoked_at=now)
            )
        admin_auth.audit(db, "block" if payload.blocked else "unblock", user.id)
    db.commit()
    return _detail(db, user)


@router.get("/audit", dependencies=[Depends(require_admin)])
def audit_log(db: Session = Depends(get_db)) -> dict:
    rows = db.execute(
        select(AdminAuditLog, func.coalesce(User.email, User.full_name))
        .outerjoin(User, User.id == AdminAuditLog.target_user_id)
        .where(AdminAuditLog.action.not_in(monitoring.ACTIONS.values()))
        .order_by(AdminAuditLog.created_at.desc())
        .limit(100)
    ).all()
    return {
        "items": [
            {"id": entry.id, "action": entry.action, "target_email": email, "created_at": entry.created_at}
            for entry, email in rows
        ]
    }


@router.get("/errors", dependencies=[Depends(require_admin)])
def errors(db: Session = Depends(get_db)) -> dict:
    return monitoring.summary(db)


@router.get("/reports", dependencies=[Depends(require_admin)])
def list_reports(
    page: int = Query(1, ge=1, le=100000),
    state: Literal["open", "resolved"] = "open",
    db: Session = Depends(get_db),
) -> dict:
    owner, reporter = aliased(User), aliased(User)
    scope = LibraryReport.resolved_at.is_(None) if state == "open" else LibraryReport.resolved_at.is_not(None)
    newest = LibraryReport.created_at if state == "open" else LibraryReport.resolved_at
    per_library = (
        select(LibraryReport.library_id, func.count().label("count"))
        .where(scope)
        .group_by(LibraryReport.library_id)
        .subquery()
    )
    rows = db.execute(
        select(LibraryReport, Library, owner, reporter, per_library.c.count)
        .join(Library, Library.id == LibraryReport.library_id)
        .join(per_library, per_library.c.library_id == Library.id)
        .join(owner, owner.id == Library.user_id)
        .join(reporter, reporter.id == LibraryReport.user_id)
        .where(scope)
        .order_by(newest.desc(), LibraryReport.id)
        .offset((page - 1) * PAGE_SIZE)
        .limit(PAGE_SIZE)
    ).all()

    def person(user) -> dict:
        return {"id": user.id, "label": user.email or user.full_name, "blocked": user.blocked_at is not None}

    return {
        "items": [
            {
                "id": report.id,
                "reason": report.reason,
                "created_at": report.created_at,
                "resolved_at": report.resolved_at,
                "library_id": library.id,
                # A library that is no longer public keeps its name private.
                "library_name": library.name if library.visibility == "public" else None,
                "library_reports": count,
                "owner": person(library_owner),
                "reporter": person(author),
            }
            for report, library, library_owner, author, count in rows
        ],
        "total": db.scalar(select(func.count()).select_from(LibraryReport).where(scope)) or 0,
        "page": page,
        "page_size": PAGE_SIZE,
    }


@router.post("/reports/{report_id}/resolve", dependencies=[Depends(require_admin)])
def resolve_report(report_id: UUID, db: Session = Depends(get_db)) -> dict:
    report = db.query(LibraryReport).filter(LibraryReport.id == report_id).with_for_update().one_or_none()
    if report is None:
        raise HTTPException(status_code=404, detail="Report not found")
    if report.resolved_at is None:
        report.resolved_at = datetime.now(UTC)
        owner_id = db.scalar(select(Library.user_id).where(Library.id == report.library_id))
        admin_auth.audit(db, "resolve_report", owner_id)
    db.commit()
    return {"id": report.id, "resolved_at": report.resolved_at}
