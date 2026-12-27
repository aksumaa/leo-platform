from urllib.parse import quote
from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from fastapi.responses import Response
from sqlalchemy.orm import Session

from app.api.helpers import ensure_library_links, get_owned_document
from app.core.database import get_db
from app.core.redis import enqueue_job
from app.deps import get_current_user
from app.models import Document, User
from app.schemas import DocumentOut
from app.services.extraction import extract_text
from app.services.storage import delete_bytes, read_bytes, require_file_uploads, store_bytes, validate_upload

router = APIRouter(prefix="/documents", tags=["documents"])


@router.post("", response_model=DocumentOut, status_code=status.HTTP_201_CREATED)
async def upload_document(
    file: UploadFile = File(...),
    title: str | None = Form(default=None),
    library_id: UUID | None = Form(default=None),
    collection_id: UUID | None = Form(default=None),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> Document:
    require_file_uploads()
    data = await file.read()
    content_type = validate_upload(file, len(data))
    library_id, collection_id = ensure_library_links(db, user, library_id, collection_id)
    storage_key = store_bytes(user.id, file.filename or "upload", data, content_type)
    extracted = extract_text(content_type, data)
    document = Document(
        user_id=user.id,
        library_id=library_id,
        collection_id=collection_id,
        title=(title or file.filename or "Untitled").strip(),
        original_filename=file.filename or "upload",
        file_url="",
        file_type=content_type,
        file_size=len(data),
        storage_key=storage_key,
        extracted_text=extracted,
    )
    db.add(document)
    db.flush()
    document.file_url = f"/api/documents/{document.id}/file"
    db.commit()
    db.refresh(document)
    enqueue_job("extract", str(document.id))
    return document


@router.get("", response_model=list[DocumentOut])
def list_documents(
    library_id: UUID | None = None,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[Document]:
    query = db.query(Document).filter(Document.user_id == user.id)
    if library_id:
        query = query.filter(Document.library_id == library_id)
    return query.order_by(Document.created_at.desc()).all()


@router.get("/{document_id}", response_model=DocumentOut)
def get_document(
    document_id: UUID,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> Document:
    return get_owned_document(db, user, document_id)


@router.get("/{document_id}/file")
def download_document(
    document_id: UUID,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> Response:
    document = get_owned_document(db, user, document_id)
    data = read_bytes(document.storage_key)
    return Response(
        content=data,
        media_type=document.file_type,
        headers={
            "Content-Disposition": f"inline; filename*=UTF-8''{quote(document.original_filename, safe='')}",
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.delete("/{document_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_document(
    document_id: UUID,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> None:
    document = get_owned_document(db, user, document_id)
    delete_bytes(document.storage_key)
    db.delete(document)
    db.commit()
