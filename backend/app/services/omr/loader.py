"""Load and validate uploaded OMR sheets from any supported image or PDF format."""

from dataclasses import dataclass
from pathlib import Path

import cv2
import numpy as np
import pymupdf

ALLOWED_IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".bmp", ".webp", ".tif", ".tiff"}
ALLOWED_PDF_EXTENSIONS = {".pdf"}
MAX_IMAGE_BYTES = 10 * 1024 * 1024  # 10 MB
MAX_PDF_BYTES = 25 * 1024 * 1024  # 25 MB
MAX_PDF_PAGES = 25
PDF_RENDER_DPI = 200
MIN_IMAGE_DIM = 250
MAX_IMAGE_DIM = 8000


class OMRLoadError(ValueError):
    """Raised when an uploaded file cannot be validated or decoded."""


@dataclass
class LoadedSheetPage:
    filename: str
    page_number: int
    image_bgr: np.ndarray


def _validate_dimensions(image: np.ndarray, label: str) -> None:
    h, w = image.shape[:2]
    if h < MIN_IMAGE_DIM or w < MIN_IMAGE_DIM:
        raise OMRLoadError(
            f"{label} resolution ({w}x{h}) is too small; minimum is {MIN_IMAGE_DIM}x{MIN_IMAGE_DIM}."
        )
    if h > MAX_IMAGE_DIM or w > MAX_IMAGE_DIM:
        raise OMRLoadError(
            f"{label} resolution ({w}x{h}) exceeds maximum supported dimension ({MAX_IMAGE_DIM}px)."
        )


def _decode_image_bytes(raw_bytes: bytes, filename: str) -> list[LoadedSheetPage]:
    arr = np.frombuffer(raw_bytes, dtype=np.uint8)
    image = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if image is None or image.size == 0:
        raise OMRLoadError(f"'{filename}' is not a valid or readable image file.")
    _validate_dimensions(image, filename)
    return [LoadedSheetPage(filename=filename, page_number=1, image_bgr=image)]


def _decode_pdf_bytes(raw_bytes: bytes, filename: str) -> list[LoadedSheetPage]:
    try:
        doc = pymupdf.open(stream=raw_bytes, filetype="pdf")
    except Exception as exc:
        raise OMRLoadError(f"'{filename}' is corrupted or unreadable as a PDF.") from exc

    pages: list[LoadedSheetPage] = []
    try:
        if doc.needs_pass:
            raise OMRLoadError(f"'{filename}' is password-protected and cannot be processed.")
        if doc.page_count == 0:
            raise OMRLoadError(f"'{filename}' contains no pages.")
        if doc.page_count > MAX_PDF_PAGES:
            raise OMRLoadError(f"'{filename}' has {doc.page_count} pages (limit is {MAX_PDF_PAGES}).")

        zoom = PDF_RENDER_DPI / 72.0
        matrix = pymupdf.Matrix(zoom, zoom)

        for idx in range(doc.page_count):
            page = doc.load_page(idx)
            pix = page.get_pixmap(matrix=matrix, alpha=False)
            rgb = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width, pix.n)
            bgr = cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR)
            _validate_dimensions(bgr, f"{filename} (page {idx + 1})")
            pages.append(LoadedSheetPage(filename=filename, page_number=idx + 1, image_bgr=bgr))
    finally:
        doc.close()

    return pages


def _looks_like_pdf(raw_bytes: bytes) -> bool:
    return raw_bytes.lstrip()[:5] == b"%PDF-"


def _looks_like_image(raw_bytes: bytes) -> bool:
    return (
        raw_bytes.startswith(b"\x89PNG\r\n\x1a\n")
        or raw_bytes.startswith(b"\xff\xd8\xff")
        or raw_bytes.startswith(b"BM")
        or raw_bytes.startswith((b"II*\x00", b"MM\x00*"))
        or (len(raw_bytes) >= 12 and raw_bytes[:4] == b"RIFF" and raw_bytes[8:12] == b"WEBP")
    )


def load_omr_pages(filename: str, raw_bytes: bytes) -> list[LoadedSheetPage]:
    """Decode any supported image or PDF file (by extension or magic bytes) into BGR arrays."""
    safe_name = Path(filename or "upload").name
    ext = Path(safe_name).suffix.lower()

    if not raw_bytes:
        raise OMRLoadError(f"'{safe_name}' is empty.")

    is_pdf = ext in ALLOWED_PDF_EXTENSIONS or _looks_like_pdf(raw_bytes)
    if is_pdf:
        if len(raw_bytes) > MAX_PDF_BYTES:
            raise OMRLoadError(f"'{safe_name}' exceeds the {MAX_PDF_BYTES // (1024 * 1024)} MB PDF limit.")
        if not _looks_like_pdf(raw_bytes):
            raise OMRLoadError(f"'{safe_name}' is not a valid PDF file.")
        return _decode_pdf_bytes(raw_bytes, safe_name)

    if ext in ALLOWED_IMAGE_EXTENSIONS or _looks_like_image(raw_bytes):
        if len(raw_bytes) > MAX_IMAGE_BYTES:
            raise OMRLoadError(f"'{safe_name}' exceeds the {MAX_IMAGE_BYTES // (1024 * 1024)} MB image limit.")
        return _decode_image_bytes(raw_bytes, safe_name)

    raise OMRLoadError(
        f"Unsupported file format '{ext or 'unknown'}' for '{safe_name}'. "
        "Upload PNG, JPG, JPEG, WEBP, BMP, TIFF, or PDF files."
    )
