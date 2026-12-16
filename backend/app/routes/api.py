import logging
import shutil
import uuid
from datetime import datetime, timezone
from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.config import get_settings
from app.core.database import get_db
from app.models import Conversation, Document, Message, utc_now
from app.schemas import ChatRequest, ChatResponse, ConversationDetail, ConversationOut, DocumentOut, MessageOut
from app.services.chunking import chunk_pages
from app.services.pdf_extraction import extract_pdf_pages
from app.services.pdf_validation import validate_pdf_upload
from app.services.rag import answer_question
from app.services.vector_store import delete_document_index, save_document_index


logger = logging.getLogger(__name__)
router = APIRouter()


def _serialize_conversation(conversation: Conversation) -> ConversationOut:
    document_ids = conversation.document_ids or []
    return ConversationOut(
        id=conversation.id,
        title=conversation.title,
        document_ids=document_ids,
        document_count=len(document_ids),
        message_count=len(conversation.messages),
        created_at=conversation.created_at,
        updated_at=conversation.updated_at,
    )


@router.get("/health")
def health_check(db: Session = Depends(get_db)):
    settings = get_settings()
    try:
        db.execute(select(1))
    except Exception as error:
        logger.exception("Database health check failed")
        raise HTTPException(status_code=503, detail="Database is unavailable.") from error
    configured_tesseract = settings.tesseract_cmd and Path(settings.tesseract_cmd).is_file()
    return {
        "status": "ok",
        "gemini_configured": bool(settings.gemini_api_key.strip()),
        "gemini_model": settings.gemini_model,
        "ocr_available": bool(configured_tesseract or shutil.which("tesseract")),
        "max_file_size_mb": settings.max_file_size_mb,
        "max_pages": settings.max_pages,
    }


@router.post("/documents", response_model=DocumentOut, status_code=201)
async def upload_document(file: UploadFile = File(...), db: Session = Depends(get_db)):
    settings = get_settings()
    try:
        validated = await validate_pdf_upload(file, settings.max_file_size_bytes, settings.max_pages)
    except Exception:
        await file.close()
        raise
    document_id = str(uuid.uuid4())
    stored_filename = f"{document_id}.pdf"
    stored_path = settings.upload_dir / stored_filename
    original_filename = Path((file.filename or "document.pdf").replace("\\", "/")).name[:255]

    try:
        stored_path.write_bytes(validated.data)
        pages = extract_pdf_pages(str(stored_path))
        chunks = chunk_pages(pages, original_filename, document_id)
        vector_count = save_document_index(document_id, chunks)
        methods = {page.extraction_method for page in pages}
        extraction_method = "mixed" if len(methods) > 1 else next(iter(methods))
        document = Document(
            id=document_id,
            original_filename=original_filename,
            stored_filename=stored_filename,
            content_type="application/pdf",
            file_size=len(validated.data),
            page_count=validated.page_count,
            status="processed",
            extraction_method=extraction_method,
            vector_count=vector_count,
        )
        db.add(document)
        db.commit()
        db.refresh(document)
        return document
    except Exception:
        db.rollback()
        stored_path.unlink(missing_ok=True)
        try:
            delete_document_index(document_id)
        except Exception:
            logger.exception("Could not clean up vector index after failed upload %s", document_id)
        raise
    finally:
        await file.close()


@router.get("/documents", response_model=list[DocumentOut])
def list_documents(db: Session = Depends(get_db)):
    return db.scalars(select(Document).order_by(Document.created_at.desc())).all()


@router.get("/documents/{document_id}", response_model=DocumentOut)
def get_document(document_id: str, db: Session = Depends(get_db)):
    document = db.get(Document, document_id)
    if not document:
        raise HTTPException(status_code=404, detail="Document not found.")
    return document


@router.get("/documents/{document_id}/file")
def get_document_file(document_id: str, db: Session = Depends(get_db)):
    document = db.get(Document, document_id)
    if not document:
        raise HTTPException(status_code=404, detail="Document not found.")
    path = get_settings().upload_dir / document.stored_filename
    if not path.is_file():
        raise HTTPException(status_code=404, detail="The uploaded PDF file is missing from storage.")
    return FileResponse(path, media_type="application/pdf", filename=document.original_filename)


@router.delete("/documents/{document_id}", status_code=204)
def delete_document(document_id: str, db: Session = Depends(get_db)):
    document = db.get(Document, document_id)
    if not document:
        raise HTTPException(status_code=404, detail="Document not found.")
    file_path = get_settings().upload_dir / document.stored_filename
    try:
        delete_document_index(document_id)
        file_path.unlink(missing_ok=True)
        for conversation in db.scalars(select(Conversation)).all():
            if document_id in (conversation.document_ids or []):
                conversation.document_ids = [item for item in conversation.document_ids if item != document_id]
                conversation.updated_at = datetime.now(timezone.utc)
        db.query(Message).filter(Message.document_id == document_id).update({Message.document_id: None})
        db.delete(document)
        db.commit()
    except OSError as error:
        db.rollback()
        logger.exception("Could not remove stored files for document %s", document_id)
        raise HTTPException(status_code=500, detail="The document could not be fully removed from storage.") from error
    return None


@router.post("/chat", response_model=ChatResponse)
def chat(payload: ChatRequest, db: Session = Depends(get_db)):
    question = payload.question.strip()
    if not question:
        raise HTTPException(status_code=422, detail="Question cannot be blank.")
    document_ids = list(dict.fromkeys(payload.document_ids))
    documents = db.scalars(
        select(Document).where(Document.id.in_(document_ids), Document.status == "processed")
    ).all()
    if len(documents) != len(document_ids):
        raise HTTPException(status_code=404, detail="One or more selected documents are missing or not ready.")

    if payload.conversation_id:
        conversation = db.scalar(
            select(Conversation)
            .options(selectinload(Conversation.messages))
            .where(Conversation.id == payload.conversation_id)
        )
        if conversation is None:
            raise HTTPException(status_code=404, detail="Conversation not found.")
        conversation.document_ids = document_ids
    else:
        conversation = Conversation(title=question[:177] + ("…" if len(question) > 177 else ""), document_ids=document_ids)
        db.add(conversation)
        db.flush()

    answer, sources = answer_question(question, document_ids, conversation)
    user_message = Message(conversation_id=conversation.id, role="user", content=question, sources=[])
    assistant_message = Message(conversation_id=conversation.id, role="assistant", content=answer, sources=sources)
    db.add_all([user_message, assistant_message])
    conversation.updated_at = utc_now()
    db.commit()
    db.refresh(assistant_message)
    return ChatResponse(
        conversation_id=conversation.id,
        answer=answer,
        sources=sources,
        created_at=assistant_message.created_at,
    )


@router.get("/conversations", response_model=list[ConversationOut])
def list_conversations(db: Session = Depends(get_db)):
    conversations = db.scalars(
        select(Conversation)
        .options(selectinload(Conversation.messages))
        .order_by(Conversation.updated_at.desc())
    ).all()
    return [_serialize_conversation(conversation) for conversation in conversations]


@router.get("/conversations/{conversation_id}", response_model=ConversationDetail)
def get_conversation(conversation_id: str, db: Session = Depends(get_db)):
    conversation = db.scalar(
        select(Conversation)
        .options(selectinload(Conversation.messages))
        .where(Conversation.id == conversation_id)
    )
    if conversation is None:
        raise HTTPException(status_code=404, detail="Conversation not found.")
    summary = _serialize_conversation(conversation)
    return ConversationDetail(
        **summary.model_dump(),
        messages=[MessageOut.model_validate(message) for message in conversation.messages],
    )
