import uuid
from dataclasses import dataclass

from langchain_text_splitters import RecursiveCharacterTextSplitter

from app.core.config import get_settings
from app.services.pdf_extraction import ExtractedPage


@dataclass(frozen=True)
class DocumentChunk:
    chunk_id: str
    text: str
    document_id: str
    document_name: str
    page_number: int
    extraction_method: str


def chunk_pages(pages: list[ExtractedPage], document_name: str, document_id: str) -> list[DocumentChunk]:
    settings = get_settings()
    splitter = RecursiveCharacterTextSplitter(
        chunk_size=settings.chunk_size,
        chunk_overlap=min(settings.chunk_overlap, settings.chunk_size - 1),
        add_start_index=False,
        strip_whitespace=True,
    )
    chunks: list[DocumentChunk] = []
    for page in pages:
        for text in splitter.split_text(page.text):
            if text.strip():
                chunks.append(
                    DocumentChunk(
                        chunk_id=str(uuid.uuid4()),
                        text=text,
                        document_id=document_id,
                        document_name=document_name,
                        page_number=page.page_number,
                        extraction_method=page.extraction_method,
                    )
                )
    if not chunks:
        raise ValueError(f"No usable text chunks were created for {document_name} ({document_id}).")
    return chunks
