from io import BytesIO
from dataclasses import dataclass

import pymupdf as fitz
from fastapi import HTTPException, UploadFile
from pypdf import PdfReader
from pypdf.errors import PdfReadError


ALLOWED_CONTENT_TYPES = {"application/pdf", "application/x-pdf"}


@dataclass(frozen=True)
class ValidatedPdf:
    data: bytes
    page_count: int


async def validate_pdf_upload(file: UploadFile, max_size_bytes: int, max_pages: int) -> ValidatedPdf:
    filename = file.filename or ""
    if not filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=415, detail="Only .pdf files are supported.")
    if file.content_type not in ALLOWED_CONTENT_TYPES:
        raise HTTPException(status_code=415, detail="The uploaded file must have the application/pdf MIME type.")

    data = await file.read(max_size_bytes + 1)
    if not data:
        raise HTTPException(status_code=400, detail="The uploaded file is empty.")
    if len(data) > max_size_bytes:
        raise HTTPException(status_code=413, detail=f"PDF exceeds the {max_size_bytes // (1024 * 1024)} MB upload limit.")
    if not data.startswith(b"%PDF-"):
        raise HTTPException(status_code=415, detail="The file does not have a valid PDF signature.")

    try:
        pdf = fitz.open(stream=data, filetype="pdf")
    except (fitz.FileDataError, RuntimeError, ValueError) as error:
        raise HTTPException(status_code=422, detail=f"The PDF is corrupt or unreadable: {error}") from error

    try:
        if pdf.needs_pass:
            raise HTTPException(status_code=422, detail="Password-protected PDFs are not supported. Remove the password and try again.")
        page_count = pdf.page_count
        if page_count < 1:
            raise HTTPException(status_code=422, detail="The PDF contains no pages.")
        if page_count > max_pages:
            raise HTTPException(status_code=413, detail=f"PDF has {page_count} pages; the maximum is {max_pages}.")
    finally:
        pdf.close()

    try:
        reader = PdfReader(BytesIO(data), strict=False)
        if reader.is_encrypted:
            raise HTTPException(status_code=422, detail="Password-protected PDFs are not supported. Remove the password and try again.")
        if len(reader.pages) != page_count:
            raise HTTPException(status_code=422, detail="PDF integrity check failed: page counts do not match.")
    except PdfReadError as error:
        raise HTTPException(status_code=422, detail=f"The PDF failed an integrity check: {error}") from error

    return ValidatedPdf(data=data, page_count=page_count)
