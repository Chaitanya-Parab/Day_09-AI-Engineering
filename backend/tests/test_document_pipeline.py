import asyncio
from io import BytesIO
from datetime import datetime, timezone, timedelta
from types import SimpleNamespace
import unittest
from unittest.mock import patch

import pymupdf as fitz
from fastapi import HTTPException, UploadFile
from pypdf import PdfWriter
from starlette.datastructures import Headers

from app.services.chunking import chunk_pages
from app.services.pdf_extraction import ExtractedPage
from app.services.pdf_validation import validate_pdf_upload
from app.services import rag
from app.schemas import ChatResponse, MessageOut


def make_pdf(page_count: int = 1) -> bytes:
    pdf = fitz.open()
    for number in range(page_count):
        page = pdf.new_page()
        page.insert_text((72, 72), f"Research paper page {number + 1} contains readable text for validation.")
    content = pdf.tobytes()
    pdf.close()
    return content


def make_upload(filename: str, content_type: str, content: bytes) -> UploadFile:
    return UploadFile(
        filename=filename,
        file=BytesIO(content),
        headers=Headers({"content-type": content_type}),
    )


class PdfValidationTests(unittest.TestCase):
    def test_accepts_a_valid_pdf_and_reports_its_pages(self):
        result = asyncio.run(
            validate_pdf_upload(
                make_upload("paper.pdf", "application/pdf", make_pdf(2)),
                max_size_bytes=1024 * 1024,
                max_pages=3,
            )
        )
        self.assertEqual(result.page_count, 2)

    def test_rejects_mime_mismatch_before_reading_content(self):
        with self.assertRaises(HTTPException) as raised:
            asyncio.run(
                validate_pdf_upload(
                    make_upload("paper.pdf", "text/plain", make_pdf()),
                    max_size_bytes=1024 * 1024,
                    max_pages=3,
                )
            )
        self.assertEqual(raised.exception.status_code, 415)

    def test_rejects_empty_file(self):
        with self.assertRaises(HTTPException) as raised:
            asyncio.run(
                validate_pdf_upload(
                    make_upload("paper.pdf", "application/pdf", b""),
                    max_size_bytes=1024 * 1024,
                    max_pages=3,
                )
            )
        self.assertEqual(raised.exception.status_code, 400)

    def test_rejects_invalid_pdf_signature(self):
        with self.assertRaises(HTTPException) as raised:
            asyncio.run(
                validate_pdf_upload(
                    make_upload("paper.pdf", "application/pdf", b"not a PDF"),
                    max_size_bytes=1024 * 1024,
                    max_pages=3,
                )
            )
        self.assertEqual(raised.exception.status_code, 415)

    def test_rejects_password_protected_pdf(self):
        writer = PdfWriter()
        writer.add_blank_page(width=100, height=100)
        writer.encrypt(user_password="secret")
        encrypted = BytesIO()
        writer.write(encrypted)

        with self.assertRaises(HTTPException) as raised:
            asyncio.run(
                validate_pdf_upload(
                    make_upload("locked.pdf", "application/pdf", encrypted.getvalue()),
                    max_size_bytes=1024 * 1024,
                    max_pages=3,
                )
            )
        self.assertEqual(raised.exception.status_code, 422)
        self.assertIn("Password-protected", raised.exception.detail)

    def test_rejects_oversized_pdf(self):
        with self.assertRaises(HTTPException) as raised:
            asyncio.run(
                validate_pdf_upload(
                    make_upload("paper.pdf", "application/pdf", make_pdf()),
                    max_size_bytes=16,
                    max_pages=3,
                )
            )
        self.assertEqual(raised.exception.status_code, 413)

    def test_rejects_a_pdf_over_the_page_limit(self):
        with self.assertRaises(HTTPException) as raised:
            asyncio.run(
                validate_pdf_upload(
                    make_upload("paper.pdf", "application/pdf", make_pdf(2)),
                    max_size_bytes=1024 * 1024,
                    max_pages=1,
                )
            )
        self.assertEqual(raised.exception.status_code, 413)


class ChunkMetadataTests(unittest.TestCase):
    def test_chunks_keep_their_source_page_and_extraction_method(self):
        pages = [
            ExtractedPage("A useful introduction. " * 80, 1, "text"),
            ExtractedPage("A scanned appendix. " * 80, 2, "ocr"),
        ]
        chunks = chunk_pages(pages, "study.pdf", "document-123")

        self.assertGreater(len(chunks), 2)
        self.assertEqual({chunk.page_number for chunk in chunks}, {1, 2})
        self.assertEqual({chunk.extraction_method for chunk in chunks}, {"text", "ocr"})
        self.assertTrue(all(chunk.document_id == "document-123" for chunk in chunks))
        self.assertTrue(all(chunk.document_name == "study.pdf" for chunk in chunks))
        self.assertEqual(len({chunk.chunk_id for chunk in chunks}), len(chunks))


class SourceTrackingTests(unittest.TestCase):
    def test_source_page_is_returned_from_retrieval_metadata_not_model_text(self):
        retrieved = [{
            "chunk_id": "chunk-1",
            "text": "The study found a substantial improvement.",
            "document_id": "document-1",
            "document_name": "study.pdf",
            "page_number": 7,
            "extraction_method": "ocr",
            "score": 0.8,
        }]
        settings = SimpleNamespace(gemini_api_key="test-key", gemini_model="test-model", retrieval_k=1)
        model = SimpleNamespace(invoke=lambda _: SimpleNamespace(content="An improvement was found."))
        with (
            patch.object(rag, "get_settings", return_value=settings),
            patch.object(rag, "search_documents", return_value=retrieved),
            patch.object(rag, "ChatGoogleGenerativeAI", return_value=model),
        ):
            _, sources = rag.answer_question("What changed?", ["document-1"], SimpleNamespace(messages=[]))

        self.assertEqual(len(sources), 1)
        self.assertEqual(sources[0]["page_number"], 7)
        self.assertEqual(sources[0]["document_name"], "study.pdf")
        self.assertEqual(sources[0]["chunk_id"], "chunk-1")
        self.assertEqual(sources[0]["extraction_method"], "ocr")


class TimestampSerializationTests(unittest.TestCase):
    def test_naive_sqlite_timestamps_are_serialized_as_utc(self):
        response = ChatResponse(
            conversation_id="conversation-1",
            answer="Answer",
            sources=[],
            created_at=datetime(2026, 12, 16, 7, 45),
        )

        self.assertEqual(response.model_dump(mode="json")["created_at"], "2026-12-16T07:45:00Z")

    def test_aware_timestamps_are_normalized_to_utc(self):
        message = MessageOut(
            id="message-1",
            role="assistant",
            content="Answer",
            sources=[],
            created_at=datetime(2026, 12, 16, 13, 15, tzinfo=timezone(timedelta(hours=5, minutes=30))),
        )

        self.assertEqual(message.model_dump(mode="json")["created_at"], "2026-12-16T07:45:00Z")


class GeminiErrorDetailTests(unittest.TestCase):
    def test_provider_status_codes_have_actionable_messages(self):
        cases = [
            (401, "API key or project access"),
            (403, "API key or project access"),
            (404, "was not found or is unavailable"),
            (429, "quota or rate limit"),
        ]
        for status_code, expected in cases:
            with self.subTest(status_code=status_code):
                error = RuntimeError("provider error")
                error.code = status_code
                self.assertIn(expected, rag._provider_error_detail(error, "gemini-test"))

    def test_unknown_provider_errors_point_to_backend_logs(self):
        detail = rag._provider_error_detail(RuntimeError("internal detail"), "gemini-test")

        self.assertIn("backend terminal", detail)
        self.assertNotIn("internal detail", detail)

    def test_value_error_includes_safe_actionable_detail(self):
        error = ValueError("Your location is not supported")
        cause = RuntimeError("provider precondition")
        cause.code = 400
        error.__cause__ = cause
        detail = rag._provider_error_detail(error, "gemini-test")

        self.assertIn("detected network location", detail)

    def test_value_error_redacts_api_key(self):
        secret = "AIza" + "x" * 36
        detail = rag._provider_error_detail(ValueError(f"request failed with {secret}"), "gemini-test", secret)

        self.assertNotIn(secret, detail)
        self.assertIn("[redacted]", detail)


if __name__ == "__main__":
    unittest.main()
