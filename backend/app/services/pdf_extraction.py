from dataclasses import dataclass

import pymupdf as fitz
import pytesseract
from fastapi import HTTPException
from PIL import Image

from app.core.config import get_settings


@dataclass(frozen=True)
class ExtractedPage:
    text: str
    page_number: int
    extraction_method: str


def extract_pdf_pages(pdf_path: str) -> list[ExtractedPage]:
    settings = get_settings()
    if settings.tesseract_cmd:
        pytesseract.pytesseract.tesseract_cmd = settings.tesseract_cmd
    extracted: list[ExtractedPage] = []
    ocr_failures: list[int] = []

    with fitz.open(pdf_path) as pdf:
        for page_index, page in enumerate(pdf):
            page_number = page_index + 1
            text = page.get_text("text").strip()
            # Pages with only a tiny selectable-text fragment are commonly scanned pages.
            if len("".join(text.split())) >= 24:
                extracted.append(ExtractedPage(text, page_number, "text"))
                continue

            try:
                pixmap = page.get_pixmap(matrix=fitz.Matrix(2, 2), alpha=False)
                image = Image.frombytes("RGB", (pixmap.width, pixmap.height), pixmap.samples)
                ocr_text = pytesseract.image_to_string(image, lang=settings.ocr_language).strip()
                if not ocr_text:
                    ocr_failures.append(page_number)
                    continue
                extracted.append(ExtractedPage(ocr_text, page_number, "ocr"))
            except pytesseract.TesseractNotFoundError as error:
                raise HTTPException(
                    status_code=422,
                    detail=f"Page {page_number} requires OCR, but Tesseract was not found. Install Tesseract OCR and set TESSERACT_CMD.",
                ) from error
            except pytesseract.TesseractError as error:
                ocr_failures.append(page_number)
                if not extracted:
                    raise HTTPException(
                        status_code=422,
                        detail=f"OCR failed on page {page_number}: {error}. Check that the '{settings.ocr_language}' Tesseract language data is installed.",
                    ) from error

    if ocr_failures:
        pages = ", ".join(str(page) for page in ocr_failures)
        raise HTTPException(
            status_code=422,
            detail=f"OCR could not extract readable text from page(s) {pages}. Verify the scan quality and Tesseract language data.",
        )
    if not extracted:
        raise HTTPException(status_code=422, detail="No readable text was extracted from this PDF.")
    return extracted
