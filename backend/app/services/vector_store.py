import json
import logging
import os
import shutil
import tempfile
import uuid
from pathlib import Path

import numpy as np
from fastapi import HTTPException

from app.core.config import get_settings
from app.services.chunking import DocumentChunk
from app.services.embeddings import get_embedding_model


logger = logging.getLogger(__name__)


def _document_index_dir(document_id: str) -> Path:
    try:
        safe_id = str(uuid.UUID(document_id))
    except ValueError as error:
        raise HTTPException(status_code=400, detail="Invalid document ID.") from error
    return get_settings().vector_store_dir / safe_id


def save_document_index(document_id: str, chunks: list[DocumentChunk]) -> int:
    try:
        import faiss
    except ImportError as error:
        raise HTTPException(status_code=503, detail="FAISS is unavailable. Install the backend requirements in a supported Python environment.") from error

    try:
        vectors = get_embedding_model().encode(
            [chunk.text for chunk in chunks],
            convert_to_numpy=True,
            normalize_embeddings=True,
            show_progress_bar=False,
        )
    except Exception as error:
        logger.exception("Could not load the local embedding model or encode document chunks")
        raise HTTPException(
            status_code=503,
            detail="The local embedding model could not be loaded. Check the backend installation and internet connection, then retry the upload.",
        ) from error
    vectors = np.ascontiguousarray(vectors, dtype=np.float32)
    index = faiss.IndexFlatIP(vectors.shape[1])
    index.add(vectors)

    metadata = [
        {
            "chunk_id": chunk.chunk_id,
            "text": chunk.text,
            "document_id": chunk.document_id,
            "document_name": chunk.document_name,
            "page_number": chunk.page_number,
            "extraction_method": chunk.extraction_method,
        }
        for chunk in chunks
    ]

    base_dir = get_settings().vector_store_dir
    destination = _document_index_dir(document_id)
    temporary_dir = Path(tempfile.mkdtemp(prefix="index-", dir=base_dir))
    try:
        faiss.write_index(index, str(temporary_dir / "index.faiss"))
        with (temporary_dir / "chunks.json").open("w", encoding="utf-8") as file:
            json.dump(metadata, file, ensure_ascii=False)
        os.replace(temporary_dir, destination)
    except Exception:
        shutil.rmtree(temporary_dir, ignore_errors=True)
        raise
    return len(chunks)


def search_documents(document_ids: list[str], query: str, limit: int) -> list[dict]:
    try:
        import faiss
    except ImportError as error:
        raise HTTPException(status_code=503, detail="FAISS is unavailable. Install the backend requirements in a supported Python environment.") from error

    try:
        query_vector = get_embedding_model().encode(
            [query],
            convert_to_numpy=True,
            normalize_embeddings=True,
            show_progress_bar=False,
        )
    except Exception as error:
        logger.exception("Could not load the local embedding model or encode the query")
        raise HTTPException(
            status_code=503,
            detail="The local embedding model could not be loaded. Check the backend installation and internet connection, then retry.",
        ) from error
    query_vector = np.ascontiguousarray(query_vector, dtype=np.float32)
    matches: list[dict] = []
    for document_id in document_ids:
        folder = _document_index_dir(document_id)
        index_path = folder / "index.faiss"
        metadata_path = folder / "chunks.json"
        if not index_path.is_file() or not metadata_path.is_file():
            raise HTTPException(status_code=409, detail=f"Search index for document {document_id} is missing. Remove and upload the document again.")
        try:
            index = faiss.read_index(str(index_path))
            with metadata_path.open("r", encoding="utf-8") as file:
                metadata = json.load(file)
        except (OSError, ValueError, RuntimeError) as error:
            logger.exception("Could not read the FAISS index for document %s", document_id)
            raise HTTPException(
                status_code=409,
                detail=f"Search index for document {document_id} is unreadable. Remove and upload the document again.",
            ) from error
        scores, indexes = index.search(query_vector, min(limit, index.ntotal))
        for score, chunk_index in zip(scores[0], indexes[0]):
            if chunk_index >= 0:
                matches.append({**metadata[int(chunk_index)], "document_id": document_id, "score": float(score)})

    matches.sort(key=lambda item: item["score"], reverse=True)
    return matches[:limit]


def delete_document_index(document_id: str) -> None:
    folder = _document_index_dir(document_id)
    if folder.exists():
        shutil.rmtree(folder)
