from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import Response
from sqlalchemy.orm import Session, selectinload

from app.api.helpers import get_owned_book
from app.core.config import get_settings
from app.core.database import get_db
from app.deps import get_current_user
from app.models import Book, Chapter, ChapterVersion, Document, Thought, User
from app.schemas import StudioRequest
from app.services.ai import complete, require_ai
from app.services.analysis import outline_from_materials, themes_from_texts
from app.services.export import export_docx, export_pdf
from app.services.permissions import EXPORT, OWN, access_scope, can_access, require_access
from app.services.usage import ASSISTANT, metered

router = APIRouter(prefix="/books", tags=["studio"])


def _materials(db: Session, user: User, book: Book) -> list[dict]:
    items = []
    for material in book.materials:
        if material.thought_id:
            thought = db.get(Thought, material.thought_id)
            if can_access(db, user, thought, OWN):
                items.append({"title": thought.title, "text": thought.content, "type": "thought"})
        if material.document_id:
            document = db.get(Document, material.document_id)
            if can_access(db, user, document, OWN):
                items.append({"title": document.title, "text": document.extracted_text or "", "type": "document"})
    return items


def _book(db: Session, user: User, book_id: UUID) -> Book:
    get_owned_book(db, user, book_id)
    return (
        db.query(Book)
        .options(selectinload(Book.chapters), selectinload(Book.materials))
        .filter(Book.id == book_id, access_scope(user, Book))
        .one()
    )


@router.post("/{book_id}/analyze")
def analyze_book(book_id: UUID, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> dict:
    book = _book(db, user, book_id)
    materials = _materials(db, user, book)
    texts = [f"{item['title']}\n{item['text']}" for item in materials]
    themes = themes_from_texts(texts)
    result = {
        "origin": "materials",
        "themes": themes,
        "material_count": len(materials),
        "summary": "Themes were counted from the thoughts and documents attached to this book.",
    }
    if get_settings().ai_configured and materials:
        result["ai_summary"] = metered(db, user.id, ASSISTANT, lambda: complete(
            [
                {
                    "role": "user",
                    "content": (
                        "Analyze these personal notes for recurring themes. Keep the author's voice. "
                        "Do not invent events.\n\n" + "\n\n".join(texts)[:6000]
                    ),
                }
            ]
        ))
        result["origin"] = "materials+ai"
    return result


@router.post("/{book_id}/outline")
def build_outline(book_id: UUID, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> dict:
    book = _book(db, user, book_id)
    materials = _materials(db, user, book)
    themes = themes_from_texts([f"{item['title']} {item['text']}" for item in materials])
    chapters = outline_from_materials(book.title, materials, themes)
    titles = [book.title, *[item["title"] for item in chapters[:3]]]
    payload = {"origin": "materials", "titles": titles, "chapters": chapters}
    if get_settings().ai_configured and materials:
        generated = metered(db, user.id, ASSISTANT, lambda: complete(
            [
                {
                    "role": "user",
                    "content": (
                        "Propose a book outline from these personal notes. Preserve the author's ideas and voice. "
                        "Return a short title list and chapter titles with one-sentence summaries.\n\n"
                        + "\n\n".join(f"{item['title']}: {item['text']}" for item in materials)[:6000]
                    ),
                }
            ]
        ))
        payload["ai_outline"] = generated
        payload["origin"] = "materials+ai"
    return payload


@router.post("/{book_id}/draft")
def draft_chapter(
    book_id: UUID,
    payload: StudioRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    require_ai()
    book = _book(db, user, book_id)
    materials = _materials(db, user, book)
    if not materials:
        raise HTTPException(status_code=400, detail="Attach thoughts or documents before drafting")
    chapter_title = payload.instruction.strip() or "Draft chapter"
    draft = metered(db, user.id, ASSISTANT, lambda: complete(
        [
            {
                "role": "user",
                "content": (
                    f"Write a first draft titled '{chapter_title}' using only these personal notes. "
                    "Keep the author's voice. Do not add events that are not in the notes.\n\n"
                    + "\n\n".join(f"{item['title']}: {item['text']}" for item in materials)[:7000]
                ),
            }
        ],
        temperature=0.4,
    ))
    return {"origin": "ai", "title": chapter_title, "content": draft}


@router.post("/{book_id}/chapters/{chapter_id}/revise")
def revise_chapter(
    book_id: UUID,
    chapter_id: UUID,
    payload: StudioRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    require_ai()
    get_owned_book(db, user, book_id)
    chapter = db.get(Chapter, chapter_id)
    if chapter is None or chapter.book_id != book_id:
        raise HTTPException(status_code=404, detail="Chapter not found")
    instruction = payload.instruction.strip() or "Improve grammar and clarity without changing the author's voice."
    revised = metered(db, user.id, ASSISTANT, lambda: complete(
        [
            {
                "role": "user",
                "content": f"{instruction}\n\nTitle: {chapter.title}\n\n{chapter.content}",
            }
        ],
        temperature=0.3,
    ))
    return {"origin": "ai", "content": revised}


@router.get("/{book_id}/chapters/{chapter_id}/versions")
def list_versions(
    book_id: UUID,
    chapter_id: UUID,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    get_owned_book(db, user, book_id)
    chapter = db.get(Chapter, chapter_id)
    if chapter is None or chapter.book_id != book_id:
        raise HTTPException(status_code=404, detail="Chapter not found")
    versions = (
        db.query(ChapterVersion)
        .filter(ChapterVersion.chapter_id == chapter_id)
        .order_by(ChapterVersion.created_at.desc())
        .limit(20)
        .all()
    )
    return {
        "items": [
            {"id": str(item.id), "title": item.title, "content": item.content, "created_at": item.created_at.isoformat()}
            for item in versions
        ]
    }


@router.post("/{book_id}/chapters/{chapter_id}/versions/{version_id}/restore")
def restore_version(
    book_id: UUID,
    chapter_id: UUID,
    version_id: UUID,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    get_owned_book(db, user, book_id)
    chapter = db.get(Chapter, chapter_id)
    version = db.get(ChapterVersion, version_id)
    if chapter is None or chapter.book_id != book_id or version is None or version.chapter_id != chapter_id:
        raise HTTPException(status_code=404, detail="Version not found")
    db.add(ChapterVersion(chapter_id=chapter.id, title=chapter.title, content=chapter.content))
    chapter.title = version.title
    chapter.content = version.content
    db.commit()
    return {"id": str(chapter.id), "title": chapter.title, "content": chapter.content}


@router.get("/{book_id}/export")
def export_book(
    book_id: UUID,
    format: str = Query(default="pdf", pattern="^(pdf|docx)$"),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> Response:
    require_access(db, user, Book, book_id, EXPORT, "Book not found")
    book = _book(db, user, book_id)
    if format == "docx":
        data = export_docx(book)
        media = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        filename = f"{book.title}.docx"
    else:
        data = export_pdf(book)
        media = "application/pdf"
        filename = f"{book.title}.pdf"
    return Response(content=data, media_type=media, headers={"Content-Disposition": f'attachment; filename="{filename}"'})
