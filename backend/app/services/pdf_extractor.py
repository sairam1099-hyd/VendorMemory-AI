"""PDF and optional Tesseract OCR text extraction."""

import io
import shutil
from pathlib import Path
import fitz  # PyMuPDF
from PIL import Image

from app.core.thresholds import MAX_UPLOAD_BYTES, P0_ALLOWED_EXTENSIONS, P1_ALLOWED_EXTENSIONS


class PdfExtractionError(ValueError):
    """Raised when an uploaded file fails validation or contains no extractable text."""


def is_tesseract_available() -> bool:
    return shutil.which("tesseract") is not None or Path(r"C:\Program Files\Tesseract-OCR\tesseract.exe").exists()


def validate_upload(filename: str, content: bytes) -> None:
    ext = Path(filename).suffix.lower()
    allowed = P1_ALLOWED_EXTENSIONS if is_tesseract_available() else P0_ALLOWED_EXTENSIONS
    if ext not in allowed:
        if ext in (".png", ".jpg", ".jpeg"):
            raise PdfExtractionError("Image OCR requires Tesseract to be installed on the server. Please upload a text-based PDF.")
        raise PdfExtractionError(f"Unsupported file type '{ext}'. Allowed: {', '.join(allowed)}.")
    if len(content) == 0:
        raise PdfExtractionError("Uploaded file is empty.")
    if len(content) > MAX_UPLOAD_BYTES:
        raise PdfExtractionError("File exceeds the 10 MB maximum upload limit.")


def extract_text_from_document(filename: str, content: bytes) -> str:
    """Extract selectable text from a PDF (or image via Tesseract if installed)."""
    ext = Path(filename).suffix.lower()
    if ext in (".png", ".jpg", ".jpeg"):
        if not is_tesseract_available():
            raise PdfExtractionError("Tesseract OCR is not installed.")
        import pytesseract  # optional when binary is installed

        img = Image.open(io.BytesIO(content))
        text = pytesseract.image_to_string(img).strip()
        if not text:
            raise PdfExtractionError("No readable text extracted from image.")
        return text

    return extract_text_from_pdf(content)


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
            "No selectable text found in PDF. Scanned PDF OCR requires Tesseract installation."
        )
    return combined
