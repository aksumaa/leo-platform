import secrets
from datetime import UTC, datetime, timedelta
from urllib.parse import quote
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import Response
from sqlalchemy import or_
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session, selectinload

from app.api.helpers import get_library_for, get_thought_for, not_found, visible_thought
from app.core.database import get_db
from app.core.security import hash_token
from app.deps import get_current_user
from app.models import (
    ContentLike,
    ContentSave,
    Document,
    Library,
    LibraryBlock,
    LibraryInvite,
    LibraryMember,
    LibraryReport,
    Thought,
    User,
)
from app.schemas import InviteCreate, LibraryOut, MemberUpdate, ReportCreate
from app.services.permissions import EXPORT, MANAGE, SHARED_VISIBILITIES, allowed, can_access, library_role, public_scope
from app.services.sharing import drop_lost_saves, libraries_out, library_out, reactions

router = APIRouter(tags=["sharing"])
MAX_ACTIVE_INVITES = 20


def _invite_out(invite: LibraryInvite) -> dict:
    return {
        "id": invite.id,
        "role": invite.role,
        "expires_at": invite.expires_at,
        "created_at": invite.created_at,
    }


def _active_invites(db: Session, library_id: UUID):
    return db.query(LibraryInvite).filter(
        LibraryInvite.library_id == library_id,
        LibraryInvite.revoked_at.is_(None),
        LibraryInvite.expires_at > datetime.now(UTC),
    )


@router.get("/shared/libraries", response_model=list[LibraryOut])
def shared_libraries(db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> list[LibraryOut]:
    rows = (
        db.query(Library)
        .join(LibraryMember, LibraryMember.library_id == Library.id)
        .filter(LibraryMember.user_id == user.id)
        .order_by(LibraryMember.created_at.desc())
        .all()
    )
    return libraries_out(db, user, allowed(db, user, rows))


@router.get("/explore", response_model=list[LibraryOut])
def explore(
    q: str | None = Query(default=None, max_length=200),
    page: int = Query(1, ge=1),
    page_size: int = Query(24, ge=1, le=60),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[LibraryOut]:
    query = db.query(Library).filter(public_scope(user))
    if q and q.strip():
        like = f"%{q.strip()}%"
        query = query.filter(or_(Library.name.ilike(like), Library.description.ilike(like)))
    rows = query.order_by(Library.updated_at.desc(), Library.id).offset((page - 1) * page_size).limit(page_size).all()
    return libraries_out(db, user, allowed(db, user, rows))


@router.get("/libraries/{library_id}/contents")
def library_contents(library_id: UUID, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> dict:
    library = get_library_for(db, user, library_id)
    thoughts = allowed(
        db,
        user,
        db.query(Thought)
        .options(selectinload(Thought.tags))
        .filter(Thought.library_id == library.id)
        .order_by(Thought.updated_at.desc())
        .limit(200)
        .all(),
    )
    documents = allowed(
        db, user, db.query(Document).filter(Document.library_id == library.id).order_by(Document.created_at.desc()).limit(200).all()
    )
    marks = reactions(db, user, "thought_id", [thought.id for thought in thoughts])
    author_ids = {thought.user_id for thought in thoughts}
    authors = dict(db.query(User.id, User.full_name).filter(User.id.in_(author_ids)).all()) if author_ids else {}
    return {
        "library": library_out(db, user, library),
        "thoughts": [
            {**visible_thought(db, user, thought), **marks[thought.id], "author_name": authors.get(thought.user_id)}
            for thought in thoughts
        ],
        "documents": [
            {
                "id": document.id,
                "user_id": document.user_id,
                "title": document.title,
                "original_filename": document.original_filename,
                "file_type": document.file_type,
                "file_size": document.file_size,
                "created_at": document.created_at,
            }
            for document in documents
        ],
    }


@router.get("/libraries/{library_id}/export")
def export_library(library_id: UUID, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> Response:
    library = get_library_for(db, user, library_id, EXPORT)
    thoughts = allowed(db, user, db.query(Thought).filter(Thought.library_id == library.id).order_by(Thought.created_at).all())
    parts = [f"# {library.name}", library.description]
    parts += [f"## {thought.title}\n\n{thought.content}" for thought in thoughts]
    filename = quote(f"{library.name}.md", safe="")
    return Response(
        content="\n\n".join(part for part in parts if part),
        media_type="text/markdown; charset=utf-8",
        headers={"Content-Disposition": f"attachment; filename*=UTF-8''{filename}", "Cache-Control": "private, no-store"},
    )


@router.get("/libraries/{library_id}/sharing")
def sharing_state(library_id: UUID, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> dict:
    library = get_library_for(db, user, library_id, MANAGE)
    members = (
        db.query(LibraryMember, User.full_name)
        .join(User, User.id == LibraryMember.user_id)
        .filter(LibraryMember.library_id == library.id)
        .order_by(LibraryMember.created_at)
        .all()
    )
    blocks = (
        db.query(LibraryBlock, User.full_name)
        .join(User, User.id == LibraryBlock.user_id)
        .filter(LibraryBlock.library_id == library.id)
        .order_by(LibraryBlock.created_at)
        .all()
    )
    invites = _active_invites(db, library.id).order_by(LibraryInvite.created_at.desc()).all()
    return {
        "visibility": library.visibility,
        "members": [{"user_id": m.user_id, "name": name, "role": m.role, "created_at": m.created_at} for m, name in members],
        "blocked": [{"user_id": b.user_id, "name": name, "created_at": b.created_at} for b, name in blocks],
        "invites": [_invite_out(invite) for invite in invites],
    }


@router.post("/libraries/{library_id}/invites", status_code=status.HTTP_201_CREATED)
def create_invite(
    library_id: UUID,
    payload: InviteCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    library = get_library_for(db, user, library_id, MANAGE)
    if library.kind == "inbox":
        raise HTTPException(status_code=400, detail="Inbox cannot be shared")
    if _active_invites(db, library.id).count() >= MAX_ACTIVE_INVITES:
        raise HTTPException(status_code=400, detail="Revoke an older invite link first")
    if library.visibility not in SHARED_VISIBILITIES:
        library.visibility = "selected"
    token = secrets.token_urlsafe(32)
    invite = LibraryInvite(
        library_id=library.id,
        token_hash=hash_token(token),
        role=payload.role,
        expires_at=datetime.now(UTC) + timedelta(hours=payload.expires_in_hours),
    )
    db.add(invite)
    db.commit()
    db.refresh(invite)
    return {**_invite_out(invite), "token": token, "path": f"/invite/{token}", "visibility": library.visibility}


@router.delete("/libraries/{library_id}/invites/{invite_id}", status_code=status.HTTP_204_NO_CONTENT)
def revoke_invite(
    library_id: UUID, invite_id: UUID, db: Session = Depends(get_db), user: User = Depends(get_current_user)
) -> None:
    library = get_library_for(db, user, library_id, MANAGE)
    invite = db.get(LibraryInvite, invite_id)
    if invite is None or invite.library_id != library.id:
        raise not_found("Invite not found")
    invite.revoked_at = invite.revoked_at or datetime.now(UTC)
    db.commit()


def _find_invite(db: Session, user: User, token: str) -> tuple[LibraryInvite, Library]:
    invite = db.query(LibraryInvite).filter(LibraryInvite.token_hash == hash_token(token)).one_or_none()
    if invite is None or invite.revoked_at is not None or invite.expires_at <= datetime.now(UTC):
        raise not_found("This invite link is invalid or has expired")
    library = db.get(Library, invite.library_id)
    if library is None or library.visibility not in SHARED_VISIBILITIES:
        raise not_found("This invite link is invalid or has expired")
    if db.get(LibraryBlock, (library.id, user.id)) is not None:
        raise not_found("This invite link is invalid or has expired")
    return invite, library


@router.get("/invites/{token}")
def preview_invite(token: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> dict:
    invite, library = _find_invite(db, user, token)
    owner = db.get(User, library.user_id)
    return {
        "library_id": library.id,
        "library_name": library.name,
        "owner_name": owner.full_name if owner else None,
        "role": invite.role,
        "expires_at": invite.expires_at,
        "current_role": library_role(db, user, library),
    }


@router.post("/invites/{token}/accept", response_model=LibraryOut)
def accept_invite(token: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> LibraryOut:
    invite, library = _find_invite(db, user, token)
    if library.user_id != user.id:
        db.execute(
            insert(LibraryMember)
            .values(library_id=library.id, user_id=user.id, role=invite.role)
            .on_conflict_do_nothing(index_elements=["library_id", "user_id"])
        )
        member = db.get(LibraryMember, (library.id, user.id))
        if member is not None and invite.role == "editor":
            member.role = "editor"
        db.commit()
    return library_out(db, user, library)


def _member(db: Session, library: Library, member_id: UUID) -> LibraryMember:
    member = db.get(LibraryMember, (library.id, member_id))
    if member is None:
        raise not_found("Member not found")
    return member


@router.put("/libraries/{library_id}/members/{member_id}")
def update_member(
    library_id: UUID,
    member_id: UUID,
    payload: MemberUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    library = get_library_for(db, user, library_id, MANAGE)
    member = _member(db, library, member_id)
    member.role = payload.role
    db.commit()
    return {"user_id": member.user_id, "role": member.role}


@router.delete("/libraries/{library_id}/members/{member_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_member(
    library_id: UUID, member_id: UUID, db: Session = Depends(get_db), user: User = Depends(get_current_user)
) -> None:
    library = get_library_for(db, user, library_id, MANAGE)
    db.delete(_member(db, library, member_id))
    drop_lost_saves(db, library, member_id)
    db.commit()


@router.post("/libraries/{library_id}/members/{member_id}/block", status_code=status.HTTP_204_NO_CONTENT)
def block_member(
    library_id: UUID, member_id: UUID, db: Session = Depends(get_db), user: User = Depends(get_current_user)
) -> None:
    library = get_library_for(db, user, library_id, MANAGE)
    db.delete(_member(db, library, member_id))
    db.execute(
        insert(LibraryBlock)
        .values(library_id=library.id, user_id=member_id)
        .on_conflict_do_nothing(index_elements=["library_id", "user_id"])
    )
    drop_lost_saves(db, library, member_id)
    db.commit()


@router.delete("/libraries/{library_id}/blocks/{member_id}", status_code=status.HTTP_204_NO_CONTENT)
def unblock_member(
    library_id: UUID, member_id: UUID, db: Session = Depends(get_db), user: User = Depends(get_current_user)
) -> None:
    library = get_library_for(db, user, library_id, MANAGE)
    block = db.get(LibraryBlock, (library.id, member_id))
    if block is None:
        raise not_found("Blocked user not found")
    db.delete(block)
    db.commit()


@router.post("/libraries/{library_id}/leave", status_code=status.HTTP_204_NO_CONTENT)
def leave_library(library_id: UUID, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> None:
    library = get_library_for(db, user, library_id)
    db.delete(_member(db, library, user.id))
    drop_lost_saves(db, library, user.id)
    db.commit()


@router.post("/libraries/{library_id}/report", status_code=status.HTTP_201_CREATED)
def report_library(
    library_id: UUID,
    payload: ReportCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    library = get_library_for(db, user, library_id)
    if library.visibility != "public" or library.user_id == user.id:
        raise HTTPException(status_code=400, detail="Only other people's public libraries can be reported")
    reason = payload.reason.strip()
    if not reason:
        raise HTTPException(status_code=422, detail="Describe the problem")
    report = db.query(LibraryReport).filter_by(library_id=library.id, user_id=user.id).with_for_update().one_or_none()
    changes = {"reason": reason}
    if report is not None and report.resolved_at is not None:
        # Reporting again after a resolution reopens the report.
        changes |= {"resolved_at": None, "created_at": datetime.now(UTC)}
    db.execute(
        insert(LibraryReport)
        .values(library_id=library.id, user_id=user.id, reason=reason)
        .on_conflict_do_update(constraint="uq_library_reports_user", set_=changes)
    )
    db.commit()
    return {"reported": True}


def _target(db: Session, user: User, kind: str, item_id: UUID) -> str:
    if kind == "libraries":
        get_library_for(db, user, item_id)
        return "library_id"
    get_thought_for(db, user, item_id)
    return "thought_id"


def _react(db: Session, user: User, model: type, kind: str, item_id: UUID, on: bool) -> dict:
    column = _target(db, user, kind, item_id)
    if on:
        constraint = f"uq_{model.__tablename__}_{column.removesuffix('_id')}"
        db.execute(insert(model).values(user_id=user.id, **{column: item_id}).on_conflict_do_nothing(constraint=constraint))
    else:
        db.query(model).filter(model.user_id == user.id, getattr(model, column) == item_id).delete(synchronize_session=False)
    db.commit()
    return reactions(db, user, column, [item_id])[item_id]


def _reaction_routes(kind: str) -> None:
    @router.get(f"/{kind}/{{item_id}}/reactions", name=f"{kind}_reactions")
    def get_reactions(item_id: UUID, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> dict:
        column = _target(db, user, kind, item_id)
        return reactions(db, user, column, [item_id])[item_id]

    @router.put(f"/{kind}/{{item_id}}/like", name=f"{kind}_like")
    def like(item_id: UUID, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> dict:
        return _react(db, user, ContentLike, kind, item_id, True)

    @router.delete(f"/{kind}/{{item_id}}/like", name=f"{kind}_unlike")
    def unlike(item_id: UUID, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> dict:
        return _react(db, user, ContentLike, kind, item_id, False)

    @router.put(f"/{kind}/{{item_id}}/save", name=f"{kind}_save")
    def save(item_id: UUID, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> dict:
        return _react(db, user, ContentSave, kind, item_id, True)

    @router.delete(f"/{kind}/{{item_id}}/save", name=f"{kind}_unsave")
    def unsave(item_id: UUID, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> dict:
        return _react(db, user, ContentSave, kind, item_id, False)


_reaction_routes("libraries")
_reaction_routes("thoughts")


@router.get("/saved")
def saved_items(db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> dict:
    saves = db.query(ContentSave).filter(ContentSave.user_id == user.id).order_by(ContentSave.created_at.desc()).limit(200).all()
    libraries: list[Library] = []
    thoughts: list[Thought] = []
    for save in saves:
        if save.library_id:
            library = db.get(Library, save.library_id)
            if can_access(db, user, library):
                libraries.append(library)
        else:
            thought = db.get(Thought, save.thought_id)
            if can_access(db, user, thought):
                thoughts.append(thought)
    marks = reactions(db, user, "thought_id", [thought.id for thought in thoughts])
    return {
        "libraries": libraries_out(db, user, libraries),
        "thoughts": [{**visible_thought(db, user, thought), **marks[thought.id]} for thought in thoughts],
    }
