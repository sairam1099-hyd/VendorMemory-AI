"""PDF validation and text extraction using PyMuPDF."""

from pathlib import Path
import fitz  # PyMuPDF

from app.core.thresholds import MAX_UPLOAD_BYTES, P0_ALLOWED_EXTENSIONS


class PdfExtractionError(ValueError):
    """Raised when an uploaded file fails validation or contains no selectable text."""


def validate_upload(filename: str, content: bytes) -> None:
    ext = Path(filename).suffix.lower()
    if ext not in P0_ALLOWED_EXTENSIONS:
        raise PdfExtractionError(
            f"Unsupported file type '{ext}'. P0 supports text-based PDF files only."
        )
    if len(content) == 0:
        raise PdfExtractionError("Uploaded file is empty.")
    if len(content) > MAX_UPLOAD_BYTES:
        raise PdfExtractionError("File exceeds the 10 MB maximum upload limit.")


def extract_text_from_pdf(content: bytes) -> str:
    """Extract selectable text from a PDF document using PyMuPDF."""
    try:
        doc = fitz.open(stream=content, filetype="pdf")
    except Exception as exc:
        raise PdfExtractionError(f"Could not read PDF file: {exc}") from exc

    try:
        pages_text = [page.get_text("text").strip() for page in doc]
    finally:
        doc.close()

    combined = "\n\n".join(t for t in pages_text if t)
    if not combined.strip():
        raise PdfExtractionError(
            "No selectable text found in PDF. Scanned/image PDF OCR is planned for P1."
        )
    return combined
