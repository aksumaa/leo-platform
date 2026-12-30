import re
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, selectinload

from app.api.helpers import get_library_for
from app.core.config import get_settings
from app.core.database import get_db
from app.core.providers import provider_for_key, provider_label
from app.deps import get_current_user
from app.models import AIConversation, AIMessage, User
from app.schemas import AssistantAsk, ConversationOut
from app.services.ai import complete
from app.services.embeddings import DIM, uses_provider_embeddings
from app.services.permissions import OWN, can_access
from app.services.retrieval import context_block, conversation_out, retrieve
from app.services.usage import ASSISTANT, TRANSCRIPTION, limits_for, release_usage, reserve_usage

router = APIRouter(prefix="/assistant", tags=["assistant"])


@router.get("/status")
def assistant_status() -> dict:
    settings = get_settings()
    return {
        "generation_configured": settings.ai_configured,
        "transcription_configured": settings.transcription_configured,
        "provider": settings.ai_provider if settings.ai_configured else None,
    }


def _model_name(value: str) -> str:
    settings = get_settings()
    if value in {settings.ai_api_key, settings.transcription_key} or provider_for_key(value) or value.startswith("sk-"):
        return "invalid"
    return value if re.fullmatch(r"[A-Za-z0-9._:/@+-]{1,100}", value) else "invalid"


@router.get("/models")
def assistant_models(db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> dict:
    """Report the resolved provider and model names. Never includes keys."""
    limits = limits_for(db, user.id)
    settings = get_settings()
    ai_provider = "anthropic" if settings.ai_provider == "anthropic" else provider_label(settings.ai_base_url)
    return {
        "ai_provider_setting": settings.ai_provider if re.fullmatch(r"[a-z0-9-]{1,32}", settings.ai_provider) else "invalid",
        "provider": ai_provider if settings.ai_configured else None,
        "model": _model_name(settings.ai_model) if settings.ai_configured else None,
        "embedding_provider": "provider" if uses_provider_embeddings() else "local",
        "embedding_model": _model_name(settings.embedding_model) if uses_provider_embeddings() else None,
        "embedding_dimensions": DIM,
        "transcription_provider": provider_label(settings.transcription_url) if settings.transcription_configured else None,
        "transcription_model": _model_name(settings.transcription_model) if settings.transcription_configured else None,
        "assistant_daily_limit": limits[ASSISTANT],
        "transcription_daily_limit": limits[TRANSCRIPTION],
    }


@router.post("/ask", response_model=ConversationOut)
def ask(payload: AssistantAsk, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> ConversationOut:
    settings = get_settings()
    if payload.conversation_id:
        conversation = db.get(AIConversation, payload.conversation_id)
        if not can_access(db, user, conversation, OWN):
            raise HTTPException(status_code=404, detail="Conversation not found")
    if payload.library_id:
        get_library_for(db, user, payload.library_id)
    usage_id = reserve_usage(db, user.id, ASSISTANT) if settings.ai_configured else None
    if not payload.conversation_id:
        conversation = AIConversation(user_id=user.id, title=payload.message.strip()[:48] or "Conversation")
        db.add(conversation)
        db.flush()

    sources = retrieve(db, user, payload.message, library_id=payload.library_id)
    db.add(AIMessage(conversation_id=conversation.id, role="user", content=payload.message.strip(), kind="message", sources=[]))

    if settings.ai_configured:
        try:
            answer = complete(
                [
                    {
                        "role": "user",
                        "content": (
                            f"Question: {payload.message.strip()}\n\n"
                            f"Retrieved personal materials:\n{context_block(sources)}\n\n"
                            "Answer from those materials. Cite source numbers when you use them."
                        ),
                    }
                ]
            )
        except HTTPException:
            release_usage(db, usage_id)
            raise
        kind = "generated"
    else:
        if sources:
            answer = (
                "Generation is not configured, so LEO will not invent an answer. "
                "These saved materials match your question."
            )
        else:
            answer = (
                "Generation is not configured, and no saved materials matched this question. "
                "LEO will not invent an answer."
            )
        kind = "retrieved"

    db.add(
        AIMessage(
            conversation_id=conversation.id,
            role="assistant",
            content=answer,
            kind=kind,
            sources=sources,
        )
    )
    db.commit()
    row = (
        db.query(AIConversation)
        .options(selectinload(AIConversation.messages))
        .filter(AIConversation.id == conversation.id)
        .one()
    )
    return conversation_out(db, user, row)
