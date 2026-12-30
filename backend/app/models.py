from __future__ import annotations

import uuid
from datetime import date, datetime

from pgvector.sqlalchemy import Vector
from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


class Base(DeclarativeBase):
    pass


def uuid_pk() -> Mapped[uuid.UUID]:
    return mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)


class TimestampMixin:
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )


class User(TimestampMixin, Base):
    __tablename__ = "users"
    __table_args__ = (
        UniqueConstraint("telegram_id", name="uq_users_telegram_id"),
        CheckConstraint("purpose IN ('memories', 'study', 'both')", name="ck_users_purpose"),
        CheckConstraint("plan IN ('free', 'pro')", name="ck_users_plan"),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    email: Mapped[str | None] = mapped_column(String(320), unique=True, index=True, nullable=True)
    password_hash: Mapped[str | None] = mapped_column(String(255), nullable=True)
    full_name: Mapped[str] = mapped_column(String(200), nullable=False)
    avatar: Mapped[str | None] = mapped_column(String(500), nullable=True)
    preferred_language: Mapped[str] = mapped_column(String(8), default="en", nullable=False)
    theme: Mapped[str] = mapped_column(String(16), default="light", nullable=False)
    onboarding_complete: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    onboarding_step: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    onboarding_preferences: Mapped[dict] = mapped_column(JSONB, nullable=False, server_default="{}")
    telegram_id: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    purpose: Mapped[str] = mapped_column(String(16), default="both", server_default="both", nullable=False)
    plan: Mapped[str] = mapped_column(String(16), default="free", server_default="free", nullable=False)
    blocked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    last_active_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    # Access tokens issued up to this moment are refused.
    sessions_revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    refresh_tokens: Mapped[list[RefreshToken]] = relationship(back_populates="user", cascade="all, delete-orphan")
    password_resets: Mapped[list["PasswordResetToken"]] = relationship(back_populates="user", cascade="all, delete-orphan")
    knowledge_links: Mapped[list["KnowledgeLink"]] = relationship(back_populates="user", cascade="all, delete-orphan")
    dashboard: Mapped["DashboardPreference | None"] = relationship(back_populates="user", cascade="all, delete-orphan", uselist=False)
    auth_accounts: Mapped[list[UserAuthAccount]] = relationship(back_populates="user", cascade="all, delete-orphan")
    libraries: Mapped[list[Library]] = relationship(back_populates="user", cascade="all, delete-orphan")
    thoughts: Mapped[list[Thought]] = relationship(back_populates="user", cascade="all, delete-orphan")
    tags: Mapped[list[Tag]] = relationship(back_populates="user", cascade="all, delete-orphan")
    documents: Mapped[list[Document]] = relationship(back_populates="user", cascade="all, delete-orphan")
    books: Mapped[list[Book]] = relationship(back_populates="user", cascade="all, delete-orphan")
    learning_items: Mapped[list[LearningItem]] = relationship(back_populates="user", cascade="all, delete-orphan")
    vocabulary: Mapped[list[Vocabulary]] = relationship(back_populates="user", cascade="all, delete-orphan")
    conversations: Mapped[list[AIConversation]] = relationship(back_populates="user", cascade="all, delete-orphan")


class RefreshToken(Base):
    __tablename__ = "refresh_tokens"
    __table_args__ = (Index("ix_refresh_tokens_user_id", "user_id"),)

    id: Mapped[uuid.UUID] = uuid_pk()
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    user: Mapped[User] = relationship(back_populates="refresh_tokens")


class PasswordResetToken(Base):
    __tablename__ = "password_reset_tokens"
    __table_args__ = (Index("ix_password_reset_tokens_user_id", "user_id"),)

    id: Mapped[uuid.UUID] = uuid_pk()
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    user: Mapped[User] = relationship(back_populates="password_resets")


class RateLimitEvent(Base):
    """One counted attempt. The key is a keyed hash, so no email or IP address is stored."""

    __tablename__ = "rate_limit_events"
    __table_args__ = (
        Index("ix_rate_limit_events_key_expires", "key_hash", "expires_at"),
        Index("ix_rate_limit_events_expires_at", "expires_at"),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    key_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)


class ReauthProof(Base):
    """A single-use proof of identity for an account without a password."""

    __tablename__ = "reauth_proofs"
    __table_args__ = (CheckConstraint("kind IN ('code', 'google')", name="ck_reauth_proofs_kind"),)

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    kind: Mapped[str] = mapped_column(String(16), primary_key=True)
    proof_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)


class UserAuthAccount(Base):
    __tablename__ = "user_auth_accounts"
    __table_args__ = (
        UniqueConstraint("provider", "provider_user_id", name="uq_auth_provider_user"),
        Index("ix_user_auth_accounts_user_id", "user_id"),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    provider: Mapped[str] = mapped_column(String(32), nullable=False)
    provider_user_id: Mapped[str] = mapped_column(String(255), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    user: Mapped[User] = relationship(back_populates="auth_accounts")


class DashboardPreference(Base):
    __tablename__ = "dashboard_preferences"

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    layout_preferences: Mapped[dict] = mapped_column(JSONB, nullable=False, server_default="{}")
    visible_widgets: Mapped[list] = mapped_column(JSONB, nullable=False, server_default="[]")
    recent_views: Mapped[list] = mapped_column(JSONB, nullable=False, server_default="[]")
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )

    user: Mapped[User] = relationship(back_populates="dashboard")


class Library(TimestampMixin, Base):
    __tablename__ = "libraries"
    __table_args__ = (Index("ix_libraries_user_id", "user_id"), Index("ix_libraries_visibility", "visibility"))

    id: Mapped[uuid.UUID] = uuid_pk()
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str] = mapped_column(Text, default="", nullable=False)
    icon: Mapped[str] = mapped_column(String(64), default="library", nullable=False)
    color: Mapped[str] = mapped_column(String(32), default="#1e4d8c", nullable=False)
    kind: Mapped[str] = mapped_column(String(32), default="personal", nullable=False)
    is_favorite: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    visibility: Mapped[str] = mapped_column(String(16), default="private", nullable=False)
    last_opened_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    user: Mapped[User] = relationship(back_populates="libraries")
    collections: Mapped[list[Collection]] = relationship(back_populates="library", cascade="all, delete-orphan")
    thoughts: Mapped[list[Thought]] = relationship(back_populates="library")
    documents: Mapped[list[Document]] = relationship(back_populates="library")


class Collection(TimestampMixin, Base):
    __tablename__ = "collections"
    __table_args__ = (Index("ix_collections_library_id", "library_id"),)

    id: Mapped[uuid.UUID] = uuid_pk()
    library_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("libraries.id", ondelete="CASCADE"), nullable=False)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str] = mapped_column(Text, default="", nullable=False)

    library: Mapped[Library] = relationship(back_populates="collections")
    thoughts: Mapped[list[Thought]] = relationship(back_populates="collection")
    documents: Mapped[list[Document]] = relationship(back_populates="collection")


class Tag(Base):
    __tablename__ = "tags"
    __table_args__ = (
        UniqueConstraint("user_id", "name", name="uq_tags_user_name"),
        Index("ix_tags_user_id", "user_id"),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    name: Mapped[str] = mapped_column(String(80), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    user: Mapped[User] = relationship(back_populates="tags")
    thoughts: Mapped[list[Thought]] = relationship(secondary="thought_tags", back_populates="tags")


class ThoughtTag(Base):
    __tablename__ = "thought_tags"

    thought_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("thoughts.id", ondelete="CASCADE"), primary_key=True)
    tag_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("tags.id", ondelete="CASCADE"), primary_key=True)


class Thought(TimestampMixin, Base):
    __tablename__ = "thoughts"
    __table_args__ = (
        Index("ix_thoughts_user_updated", "user_id", "updated_at"),
        Index("ix_thoughts_user_favorite", "user_id", "is_favorite"),
        Index("ix_thoughts_library_id", "library_id"),
        Index("ix_thoughts_collection_id", "collection_id"),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    library_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("libraries.id", ondelete="SET NULL"), nullable=True)
    collection_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("collections.id", ondelete="SET NULL"), nullable=True)
    document_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("documents.id", ondelete="SET NULL"), nullable=True)
    title: Mapped[str] = mapped_column(String(300), nullable=False)
    content: Mapped[str] = mapped_column(Text, default="", nullable=False)
    content_type: Mapped[str] = mapped_column(String(32), default="note", nullable=False)
    is_favorite: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    url: Mapped[str | None] = mapped_column(String(1000), nullable=True)
    embedding: Mapped[list[float] | None] = mapped_column(Vector(1536), nullable=True)
    embedding_kind: Mapped[str | None] = mapped_column(String(32), nullable=True)
    detected_language: Mapped[str | None] = mapped_column(String(16), nullable=True)
    source_filename: Mapped[str | None] = mapped_column(String(300), nullable=True)

    user: Mapped[User] = relationship(back_populates="thoughts")
    library: Mapped[Library | None] = relationship(back_populates="thoughts")
    collection: Mapped[Collection | None] = relationship(back_populates="thoughts")
    document: Mapped[Document | None] = relationship(back_populates="thoughts")
    tags: Mapped[list[Tag]] = relationship(secondary="thought_tags", back_populates="thoughts")


class Document(TimestampMixin, Base):
    __tablename__ = "documents"
    __table_args__ = (
        Index("ix_documents_user_id", "user_id"),
        Index("ix_documents_library_id", "library_id"),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    library_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("libraries.id", ondelete="SET NULL"), nullable=True)
    collection_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("collections.id", ondelete="SET NULL"), nullable=True)
    title: Mapped[str] = mapped_column(String(300), nullable=False)
    original_filename: Mapped[str] = mapped_column(String(300), nullable=False)
    file_url: Mapped[str] = mapped_column(String(500), nullable=False)
    file_type: Mapped[str] = mapped_column(String(120), nullable=False)
    file_size: Mapped[int] = mapped_column(BigInteger, nullable=False)
    storage_key: Mapped[str] = mapped_column(String(500), nullable=False)
    extracted_text: Mapped[str | None] = mapped_column(Text, nullable=True)

    user: Mapped[User] = relationship(back_populates="documents")
    library: Mapped[Library | None] = relationship(back_populates="documents")
    collection: Mapped[Collection | None] = relationship(back_populates="documents")
    thoughts: Mapped[list[Thought]] = relationship(back_populates="document")


class Book(TimestampMixin, Base):
    __tablename__ = "books"
    __table_args__ = (Index("ix_books_user_id", "user_id"),)

    id: Mapped[uuid.UUID] = uuid_pk()
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    title: Mapped[str] = mapped_column(String(300), nullable=False)
    description: Mapped[str] = mapped_column(Text, default="", nullable=False)
    cover_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    status: Mapped[str] = mapped_column(String(32), default="draft", nullable=False)

    user: Mapped[User] = relationship(back_populates="books")
    chapters: Mapped[list[Chapter]] = relationship(
        back_populates="book",
        cascade="all, delete-orphan",
        order_by="Chapter.position",
    )
    materials: Mapped[list[BookMaterial]] = relationship(back_populates="book", cascade="all, delete-orphan")


class Chapter(TimestampMixin, Base):
    __tablename__ = "chapters"
    __table_args__ = (
        UniqueConstraint("book_id", "position", name="uq_chapters_book_position"),
        Index("ix_chapters_book_id", "book_id"),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    book_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("books.id", ondelete="CASCADE"), nullable=False)
    parent_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("chapters.id", ondelete="SET NULL"), nullable=True)
    title: Mapped[str] = mapped_column(String(300), nullable=False)
    content: Mapped[str] = mapped_column(Text, default="", nullable=False)
    position: Mapped[int] = mapped_column(Integer, nullable=False)

    book: Mapped[Book] = relationship(back_populates="chapters")
    versions: Mapped[list["ChapterVersion"]] = relationship(back_populates="chapter", cascade="all, delete-orphan")


class BookMaterial(Base):
    __tablename__ = "book_materials"
    __table_args__ = (
        CheckConstraint(
            "(thought_id IS NOT NULL) OR (document_id IS NOT NULL)",
            name="ck_book_materials_has_source",
        ),
        Index("ix_book_materials_book_id", "book_id"),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    book_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("books.id", ondelete="CASCADE"), nullable=False)
    thought_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("thoughts.id", ondelete="CASCADE"), nullable=True)
    document_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("documents.id", ondelete="CASCADE"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    book: Mapped[Book] = relationship(back_populates="materials")
    thought: Mapped[Thought | None] = relationship()
    document: Mapped[Document | None] = relationship()


class LearningItem(TimestampMixin, Base):
    __tablename__ = "learning_items"
    __table_args__ = (Index("ix_learning_items_user_id", "user_id"),)

    id: Mapped[uuid.UUID] = uuid_pk()
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    title: Mapped[str] = mapped_column(String(300), nullable=False)
    content: Mapped[str] = mapped_column(Text, default="", nullable=False)
    category: Mapped[str] = mapped_column(String(64), default="general", nullable=False)
    progress: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    user: Mapped[User] = relationship(back_populates="learning_items")


class Vocabulary(TimestampMixin, Base):
    __tablename__ = "vocabulary"
    __table_args__ = (Index("ix_vocabulary_user_id", "user_id"),)

    id: Mapped[uuid.UUID] = uuid_pk()
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    word: Mapped[str] = mapped_column(String(200), nullable=False)
    translation: Mapped[str] = mapped_column(String(300), default="", nullable=False)
    definition: Mapped[str] = mapped_column(Text, default="", nullable=False)
    example: Mapped[str] = mapped_column(Text, default="", nullable=False)
    language: Mapped[str] = mapped_column(String(16), default="en", nullable=False)
    topic: Mapped[str] = mapped_column(String(80), default="general", nullable=False)
    difficulty: Mapped[str] = mapped_column(String(32), default="new", nullable=False)
    next_review_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    user: Mapped[User] = relationship(back_populates="vocabulary")


class AIConversation(Base):
    __tablename__ = "ai_conversations"
    __table_args__ = (Index("ix_ai_conversations_user_id", "user_id"),)

    id: Mapped[uuid.UUID] = uuid_pk()
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    title: Mapped[str] = mapped_column(String(300), default="Conversation", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    user: Mapped[User] = relationship(back_populates="conversations")
    messages: Mapped[list[AIMessage]] = relationship(back_populates="conversation", cascade="all, delete-orphan")


class AIMessage(Base):
    __tablename__ = "ai_messages"
    __table_args__ = (Index("ix_ai_messages_conversation_id", "conversation_id"),)

    id: Mapped[uuid.UUID] = uuid_pk()
    conversation_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("ai_conversations.id", ondelete="CASCADE"),
        nullable=False,
    )
    role: Mapped[str] = mapped_column(String(32), nullable=False)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    kind: Mapped[str] = mapped_column(String(32), default="message", nullable=False)
    sources: Mapped[list] = mapped_column(JSONB, nullable=False, server_default="[]")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    conversation: Mapped[AIConversation] = relationship(back_populates="messages")


class ChapterVersion(Base):
    __tablename__ = "chapter_versions"
    __table_args__ = (Index("ix_chapter_versions_chapter_id", "chapter_id"),)

    id: Mapped[uuid.UUID] = uuid_pk()
    chapter_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("chapters.id", ondelete="CASCADE"), nullable=False)
    title: Mapped[str] = mapped_column(String(300), nullable=False)
    content: Mapped[str] = mapped_column(Text, default="", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    chapter: Mapped[Chapter] = relationship(back_populates="versions")


class KnowledgeLink(Base):
    __tablename__ = "knowledge_links"
    __table_args__ = (
        UniqueConstraint(
            "user_id",
            "source_type",
            "source_id",
            "target_type",
            "target_id",
            name="uq_knowledge_links_pair",
        ),
        Index("ix_knowledge_links_user_id", "user_id"),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    source_type: Mapped[str] = mapped_column(String(32), nullable=False)
    source_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    target_type: Mapped[str] = mapped_column(String(32), nullable=False)
    target_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    relation: Mapped[str] = mapped_column(String(80), default="related", nullable=False)
    origin: Mapped[str] = mapped_column(String(16), default="user", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    user: Mapped[User] = relationship(back_populates="knowledge_links")


class TranscriptionUsage(Base):
    __tablename__ = "transcription_usage"
    __table_args__ = (
        Index("ix_transcription_usage_user_created", "user_id", "created_at"),
        Index("ix_transcription_usage_user_feature_created", "user_id", "feature", "created_at"),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    feature: Mapped[str] = mapped_column(String(32), default="transcription", server_default="transcription", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class TelegramChat(TimestampMixin, Base):
    __tablename__ = "telegram_chats"
    __table_args__ = (
        CheckConstraint("language IS NULL OR language IN ('uz', 'ru', 'en')", name="ck_telegram_chats_language"),
    )

    telegram_id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=False)
    language: Mapped[str | None] = mapped_column(String(8), nullable=True)
    awaiting_question_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    default_library_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("libraries.id", ondelete="SET NULL", name="fk_telegram_chats_default_library_id"), nullable=True
    )
    shelf_thought_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("thoughts.id", ondelete="SET NULL", name="fk_telegram_chats_shelf_thought_id"), nullable=True
    )
    shelf_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class TelegramShelfMove(Base):
    """The last bot move of a note, kept so it can be undone."""

    __tablename__ = "telegram_shelf_moves"

    thought_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("thoughts.id", ondelete="CASCADE"), primary_key=True)
    library_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("libraries.id", ondelete="CASCADE"), nullable=False)
    previous_library_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("libraries.id", ondelete="SET NULL"), nullable=True
    )


class TelegramLinkCode(Base):
    __tablename__ = "telegram_link_codes"
    __table_args__ = (
        UniqueConstraint("code_hash", name="uq_telegram_link_codes_code_hash"),
        Index("ix_telegram_link_codes_user_id", "user_id"),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    code_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class TelegramUpdate(Base):
    __tablename__ = "telegram_updates"
    __table_args__ = (Index("ix_telegram_updates_created_at", "created_at"),)

    update_id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class LibraryMember(Base):
    __tablename__ = "library_members"
    __table_args__ = (
        CheckConstraint("role IN ('viewer', 'editor')", name="ck_library_members_role"),
        Index("ix_library_members_user_id", "user_id"),
    )

    library_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("libraries.id", ondelete="CASCADE"), primary_key=True)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    role: Mapped[str] = mapped_column(String(16), default="viewer", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class LibraryInvite(Base):
    __tablename__ = "library_invites"
    __table_args__ = (
        CheckConstraint("role IN ('viewer', 'editor')", name="ck_library_invites_role"),
        UniqueConstraint("token_hash", name="uq_library_invites_token_hash"),
        Index("ix_library_invites_library_id", "library_id"),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    library_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("libraries.id", ondelete="CASCADE"), nullable=False)
    token_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    role: Mapped[str] = mapped_column(String(16), default="viewer", nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class LibraryBlock(Base):
    __tablename__ = "library_blocks"
    __table_args__ = (Index("ix_library_blocks_user_id", "user_id"),)

    library_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("libraries.id", ondelete="CASCADE"), primary_key=True)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class ContentLike(Base):
    __tablename__ = "content_likes"
    __table_args__ = (
        CheckConstraint("(library_id IS NULL) <> (thought_id IS NULL)", name="ck_content_likes_target"),
        UniqueConstraint("user_id", "library_id", name="uq_content_likes_library"),
        UniqueConstraint("user_id", "thought_id", name="uq_content_likes_thought"),
        Index("ix_content_likes_library_id", "library_id"),
        Index("ix_content_likes_thought_id", "thought_id"),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    library_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("libraries.id", ondelete="CASCADE"), nullable=True)
    thought_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("thoughts.id", ondelete="CASCADE"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class ContentSave(Base):
    """A bookmark that points at the original library or note."""

    __tablename__ = "content_saves"
    __table_args__ = (
        CheckConstraint("(library_id IS NULL) <> (thought_id IS NULL)", name="ck_content_saves_target"),
        UniqueConstraint("user_id", "library_id", name="uq_content_saves_library"),
        UniqueConstraint("user_id", "thought_id", name="uq_content_saves_thought"),
        Index("ix_content_saves_library_id", "library_id"),
        Index("ix_content_saves_thought_id", "thought_id"),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    library_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("libraries.id", ondelete="CASCADE"), nullable=True)
    thought_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("thoughts.id", ondelete="CASCADE"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class LibraryReport(Base):
    __tablename__ = "library_reports"
    __table_args__ = (
        UniqueConstraint("library_id", "user_id", name="uq_library_reports_user"),
        Index("ix_library_reports_user_id", "user_id"),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    library_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("libraries.id", ondelete="CASCADE"), nullable=False)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    reason: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class UsageEvent(Base):
    """One metered use. Holds counts and cost only, never content."""

    __tablename__ = "usage_events"
    __table_args__ = (Index("ix_usage_events_user_created", "user_id", "created_at"),)

    id: Mapped[uuid.UUID] = uuid_pk()
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    feature: Mapped[str] = mapped_column(String(32), nullable=False)
    model: Mapped[str | None] = mapped_column(String(120), nullable=True)
    input_tokens: Mapped[int] = mapped_column(Integer, default=0, server_default="0", nullable=False)
    output_tokens: Mapped[int] = mapped_column(Integer, default=0, server_default="0", nullable=False)
    audio_seconds: Mapped[float] = mapped_column(Float, default=0, server_default="0", nullable=False)
    cost_usd: Mapped[float | None] = mapped_column(Float, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class AdminState(Base):
    """Login protection for the single admin account."""

    __tablename__ = "admin_state"
    __table_args__ = (CheckConstraint("id = 1", name="ck_admin_state_single"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=False)
    failed_attempts: Mapped[int] = mapped_column(Integer, default=0, server_default="0", nullable=False)
    window_started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    locked_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    last_totp_step: Mapped[int] = mapped_column(BigInteger, default=0, server_default="0", nullable=False)


class AdminSession(Base):
    __tablename__ = "admin_sessions"

    id: Mapped[uuid.UUID] = uuid_pk()
    token_hash: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    credentials_tag: Mapped[str] = mapped_column(String(64), nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class AdminAuditLog(Base):
    __tablename__ = "admin_audit_log"
    __table_args__ = (Index("ix_admin_audit_log_created_at", "created_at"),)

    id: Mapped[uuid.UUID] = uuid_pk()
    action: Mapped[str] = mapped_column(String(32), nullable=False)
    # Set only on error events (see app.services.monitoring).
    detail: Mapped[str | None] = mapped_column(String(300), nullable=True)
    target_user_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class Wallet(Base):
    """Coin balance and timed Pro access. users.plan = 'pro' stays the open-ended admin grant."""

    __tablename__ = "wallets"
    __table_args__ = (CheckConstraint("balance >= 0", name="ck_wallets_balance"),)

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    balance: Mapped[int] = mapped_column(Integer, default=0, server_default="0", nullable=False)
    referral_code: Mapped[str] = mapped_column(String(16), unique=True, nullable=False)
    pro_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class CoinEntry(Base):
    __tablename__ = "coin_ledger"
    __table_args__ = (
        UniqueConstraint("idempotency_key", name="uq_coin_ledger_key"),
        Index("ix_coin_ledger_user_created", "user_id", "created_at"),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    amount: Mapped[int] = mapped_column(Integer, nullable=False)
    balance_after: Mapped[int] = mapped_column(Integer, nullable=False)
    reason: Mapped[str] = mapped_column(String(32), nullable=False)
    note: Mapped[str | None] = mapped_column(String(300), nullable=True)
    idempotency_key: Mapped[str] = mapped_column(String(160), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class RewardClaim(Base):
    """HMAC of an email, Google or Telegram identity that used its signup rewards. Survives account deletion."""

    __tablename__ = "reward_claims"
    __table_args__ = (Index("ix_reward_claims_user_id", "user_id"),)

    kind: Mapped[str] = mapped_column(String(16), primary_key=True)
    identity_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class Referral(Base):
    __tablename__ = "referrals"
    __table_args__ = (
        UniqueConstraint("invitee_id", name="uq_referrals_invitee"),
        CheckConstraint("status IN ('pending', 'rewarded', 'rejected')", name="ck_referrals_status"),
        CheckConstraint("inviter_id <> invitee_id", name="ck_referrals_not_self"),
        Index("ix_referrals_inviter_id", "inviter_id"),
    )

    id: Mapped[uuid.UUID] = uuid_pk()
    inviter_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    invitee_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    source: Mapped[str] = mapped_column(String(16), nullable=False)
    status: Mapped[str] = mapped_column(String(16), default="pending", server_default="pending", nullable=False)
    reject_reason: Mapped[str | None] = mapped_column(String(32), nullable=True)
    active_days: Mapped[int] = mapped_column(Integer, default=0, server_default="0", nullable=False)
    last_active_on: Mapped[date | None] = mapped_column(Date, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    rewarded_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class PendingReferral(Base):
    """A bot /start ref_CODE from a Telegram account that has no LEO account yet."""

    __tablename__ = "pending_referrals"

    telegram_id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=False)
    inviter_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
