from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field


Purpose = Literal["memories", "study", "both"]


class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    full_name: str = Field(min_length=1, max_length=200)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)
    remember: bool = True


class CredentialsRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)


class RefreshRequest(BaseModel):
    refresh_token: str


class TelegramMiniAppAuthRequest(BaseModel):
    init_data: str = Field(min_length=1, max_length=8192)


class GoogleLinkRequest(BaseModel):
    password: str = Field(min_length=1, max_length=128)


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    user: "UserOut"


class UserOut(ORMModel):
    id: UUID
    email: EmailStr | None = None
    has_password: bool = True
    full_name: str
    display_name: str
    avatar: str | None
    avatar_url: str | None
    preferred_language: str
    theme: str
    onboarding_complete: bool
    onboarding_completed: bool
    onboarding_step: int
    onboarding_preferences: dict
    purpose: str = "both"
    created_at: datetime
    updated_at: datetime

    @classmethod
    def from_user(cls, user) -> "UserOut":
        return cls(
            id=user.id,
            email=user.email,
            has_password=bool(user.password_hash),
            full_name=user.full_name,
            display_name=user.full_name,
            avatar=user.avatar,
            avatar_url=user.avatar,
            preferred_language=user.preferred_language,
            theme=user.theme,
            onboarding_complete=user.onboarding_complete,
            onboarding_completed=user.onboarding_complete,
            onboarding_step=user.onboarding_step,
            onboarding_preferences=user.onboarding_preferences or {},
            purpose=user.purpose or "both",
            created_at=user.created_at,
            updated_at=user.updated_at,
        )


class UserUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=1, max_length=200)
    display_name: str | None = Field(default=None, min_length=1, max_length=200)
    preferred_language: str | None = None
    theme: str | None = None
    onboarding_complete: bool | None = None
    onboarding_completed: bool | None = None
    onboarding_step: int | None = Field(default=None, ge=1, le=5)
    onboarding_preferences: dict | None = None
    purpose: Purpose | None = None
    avatar: str | None = None
    avatar_url: str | None = None


class ForgotPasswordRequest(BaseModel):
    email: EmailStr
    language: Literal["en", "ru", "uz"] | None = None


class ResetPasswordRequest(BaseModel):
    token: str = Field(min_length=16, max_length=200)
    password: str = Field(min_length=8, max_length=128)


class OnboardingCompleteRequest(BaseModel):
    preferred_language: str | None = None
    theme: str | None = None
    onboarding_preferences: dict = {}
    libraries: list[str] = []
    purpose: Purpose | None = None


class DashboardOut(ORMModel):
    user_id: UUID
    layout_preferences: dict
    visible_widgets: list
    recent_views: list
    updated_at: datetime


class DashboardUpdate(BaseModel):
    layout_preferences: dict | None = None
    visible_widgets: list[str] | None = None
    recent_views: list[dict] | None = None


class RecentViewIn(BaseModel):
    href: str = Field(min_length=1, max_length=300)
    title: str = Field(min_length=1, max_length=300)
    kind: str = Field(min_length=1, max_length=40)


class TagOut(ORMModel):
    id: UUID
    name: str


class ThoughtCreate(BaseModel):
    title: str | None = Field(default=None, max_length=300)
    content: str = ""
    content_type: str = "note"
    library_id: UUID | None = None
    collection_id: UUID | None = None
    document_id: UUID | None = None
    is_favorite: bool = False
    url: str | None = None
    tags: list[str] = []


class ThoughtUpdate(BaseModel):
    title: str | None = Field(default=None, max_length=300)
    content: str | None = None
    content_type: str | None = None
    library_id: UUID | None = None
    collection_id: UUID | None = None
    document_id: UUID | None = None
    is_favorite: bool | None = None
    url: str | None = None
    tags: list[str] | None = None


class ThoughtOut(ORMModel):
    id: UUID
    user_id: UUID
    library_id: UUID | None
    collection_id: UUID | None
    document_id: UUID | None
    title: str
    content: str
    content_type: str
    is_favorite: bool
    url: str | None
    tags: list[str] = []
    detected_language: str | None = None
    source_filename: str | None = None
    created_at: datetime
    updated_at: datetime


class Page(BaseModel):
    items: list
    total: int
    page: int
    page_size: int


class LibraryCreate(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    description: str = ""
    icon: str = "library"
    color: str = "#6d28d9"
    kind: str = "personal"
    visibility: str = "private"
    confirm_public: bool = False


class LibraryUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = None
    icon: str | None = None
    color: str | None = None
    kind: str | None = None
    is_favorite: bool | None = None
    visibility: str | None = None
    confirm_public: bool = False


class LibraryOut(ORMModel):
    id: UUID
    user_id: UUID
    name: str
    description: str
    icon: str
    color: str
    kind: str
    is_favorite: bool
    visibility: str = "private"
    created_at: datetime
    updated_at: datetime
    last_opened_at: datetime
    role: str = "owner"
    owner_name: str | None = None
    like_count: int = 0
    liked: bool = False
    saved: bool = False
    note_count: int = 0


class InviteCreate(BaseModel):
    role: Literal["viewer", "editor"] = "viewer"
    expires_in_hours: int = Field(default=168, ge=1, le=720)


class MemberUpdate(BaseModel):
    role: Literal["viewer", "editor"]


class ReportCreate(BaseModel):
    reason: str = Field(min_length=1, max_length=1000)


class CollectionCreate(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    description: str = ""


class CollectionUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = None


class CollectionOut(ORMModel):
    id: UUID
    library_id: UUID
    name: str
    description: str
    created_at: datetime
    updated_at: datetime


class MaterialAssign(BaseModel):
    thought_ids: list[UUID] = []
    document_ids: list[UUID] = []
    collection_id: UUID | None = None


class MaterialMove(BaseModel):
    thought_ids: list[UUID] = []
    document_ids: list[UUID] = []
    target_library_id: UUID
    target_collection_id: UUID | None = None


class DocumentOut(ORMModel):
    id: UUID
    user_id: UUID
    library_id: UUID | None
    collection_id: UUID | None
    title: str
    original_filename: str
    file_url: str
    file_type: str
    file_size: int
    extracted_text: str | None
    created_at: datetime
    updated_at: datetime


class BookCreate(BaseModel):
    title: str = Field(min_length=1, max_length=300)
    description: str = ""
    cover_url: str | None = None
    status: str = "draft"


class BookUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=300)
    description: str | None = None
    cover_url: str | None = None
    status: str | None = None


class ChapterCreate(BaseModel):
    title: str = Field(min_length=1, max_length=300)
    content: str = ""
    position: int | None = None
    parent_id: UUID | None = None


class ChapterUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=300)
    content: str | None = None
    position: int | None = None


class ChapterOut(ORMModel):
    id: UUID
    book_id: UUID
    title: str
    content: str
    position: int
    parent_id: UUID | None = None
    created_at: datetime
    updated_at: datetime


class ChapterReorder(BaseModel):
    chapter_ids: list[UUID]


class BookMaterialCreate(BaseModel):
    thought_id: UUID | None = None
    document_id: UUID | None = None


class BookMaterialOut(ORMModel):
    id: UUID
    book_id: UUID
    thought_id: UUID | None
    document_id: UUID | None
    created_at: datetime


class BookOut(ORMModel):
    id: UUID
    user_id: UUID
    title: str
    description: str
    cover_url: str | None
    status: str
    created_at: datetime
    updated_at: datetime
    chapters: list[ChapterOut] = []
    materials: list[BookMaterialOut] = []


class LearningCreate(BaseModel):
    title: str = Field(min_length=1, max_length=300)
    content: str = ""
    category: str = "general"
    progress: int = Field(default=0, ge=0, le=100)


class LearningUpdate(BaseModel):
    title: str | None = None
    content: str | None = None
    category: str | None = None
    progress: int | None = Field(default=None, ge=0, le=100)


class LearningOut(ORMModel):
    id: UUID
    user_id: UUID
    title: str
    content: str
    category: str
    progress: int
    created_at: datetime
    updated_at: datetime


class VocabularyCreate(BaseModel):
    word: str = Field(min_length=1, max_length=200)
    translation: str = ""
    definition: str = ""
    example: str = ""
    language: str = "en"
    topic: str = "general"


class VocabularyUpdate(BaseModel):
    word: str | None = None
    translation: str | None = None
    definition: str | None = None
    example: str | None = None
    language: str | None = None
    topic: str | None = None
    difficulty: str | None = None


class VocabularyOut(ORMModel):
    id: UUID
    user_id: UUID
    word: str
    translation: str
    definition: str
    example: str
    language: str
    topic: str
    difficulty: str
    next_review_at: datetime
    created_at: datetime
    updated_at: datetime


class ConversationCreate(BaseModel):
    title: str = "Conversation"


class MessageCreate(BaseModel):
    role: str = "user"
    content: str = Field(min_length=1)


class MessageOut(ORMModel):
    id: UUID
    conversation_id: UUID
    role: str
    content: str
    kind: str = "message"
    sources: list = []
    created_at: datetime


class AssistantAsk(BaseModel):
    message: str = Field(min_length=1, max_length=4000)
    conversation_id: UUID | None = None
    library_id: UUID | None = None


class KnowledgeLinkCreate(BaseModel):
    source_type: str
    source_id: UUID
    target_type: str
    target_id: UUID
    relation: str = "related"


class StudioRequest(BaseModel):
    instruction: str = ""
    chapter_id: UUID | None = None


class ConversationOut(ORMModel):
    id: UUID
    user_id: UUID
    title: str
    created_at: datetime
    messages: list[MessageOut] = []
