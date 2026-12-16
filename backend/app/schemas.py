from datetime import datetime, timezone
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, field_serializer


class APIModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    @field_serializer("*", when_used="json")
    def serialize_datetimes_as_utc(self, value: Any) -> Any:
        if not isinstance(value, datetime):
            return value
        if value.tzinfo is None:
            value = value.replace(tzinfo=timezone.utc)
        return value.astimezone(timezone.utc)


class DocumentOut(APIModel):
    id: str
    original_filename: str
    content_type: str
    file_size: int
    page_count: int
    status: str
    extraction_method: str
    vector_count: int
    created_at: datetime


class SourceOut(BaseModel):
    document_id: str
    document_name: str
    page_number: int
    excerpt: str
    chunk_id: str
    extraction_method: str


class ChatRequest(APIModel):
    question: str = Field(min_length=1, max_length=4000)
    document_ids: list[str] = Field(min_length=1, max_length=50)
    conversation_id: str | None = None


class ChatResponse(APIModel):
    conversation_id: str
    answer: str
    sources: list[SourceOut]
    created_at: datetime


class MessageOut(APIModel):
    id: str
    role: str
    content: str
    sources: list[SourceOut]
    created_at: datetime


class ConversationOut(APIModel):
    id: str
    title: str
    document_ids: list[str]
    document_count: int
    message_count: int
    created_at: datetime
    updated_at: datetime


class ConversationDetail(ConversationOut):
    messages: list[MessageOut]
