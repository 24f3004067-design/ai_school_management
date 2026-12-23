"""Dedicated extractor for student OMR sheets (kept separate from master key extraction)."""

import hashlib
from dataclasses import dataclass

import cv2

from app.services.omr.loader import OMRLoadError, load_omr_pages
from app.services.omr.pipeline import process_loaded_page


@dataclass(frozen=True)
class StudentSheetExtraction:
    filename: str
    page_number: int
    file_sha256: str
    ok: bool
    extraction_mode: str | None
    roll_number: str | None
    subject_code: str | None
    answers: dict[str, list[str]]
    multiple_marked_questions: list[str]
    blank_questions: list[str]
    uncertain_questions: list[str]
    issues: list[str]
    rotation_applied: int
    preview_image_bytes: bytes | None


def _encode_png(image_bgr) -> bytes | None:
    ok, buf = cv2.imencode(".png", image_bgr)
    return buf.tobytes() if ok else None


def extract_student_sheets_from_file(filename: str, raw_bytes: bytes) -> list[StudentSheetExtraction]:
    """Decode one student image or multi-page PDF and extract roll number, subject code, and answers."""
    file_sha256 = hashlib.sha256(raw_bytes).hexdigest()

    try:
        pages = load_omr_pages(filename, raw_bytes)
    except OMRLoadError as exc:
        return [
            StudentSheetExtraction(
                filename=filename,
                page_number=1,
                file_sha256=file_sha256,
                ok=False,
                extraction_mode=None,
                roll_number=None,
                subject_code=None,
                answers={},
                multiple_marked_questions=[],
                blank_questions=[],
                uncertain_questions=[],
                issues=[str(exc)],
                rotation_applied=0,
                preview_image_bytes=None,
            )
        ]

    outputs: list[StudentSheetExtraction] = []
    for page in pages:
        res = process_loaded_page(page)
        outputs.append(
            StudentSheetExtraction(
                filename=page.filename,
                page_number=page.page_number,
                file_sha256=file_sha256,
                ok=res.status != "error",
                extraction_mode=res.extraction_mode,
                roll_number=res.roll_number,
                subject_code=(res.subject_code or "").strip().upper() or None,
                answers=res.answers,
                multiple_marked_questions=res.multiple_marked_questions,
                blank_questions=res.blank_questions,
                uncertain_questions=res.uncertain_questions,
                issues=res.issues,
                rotation_applied=res.rotation_applied,
                preview_image_bytes=_encode_png(page.image_bgr),
            )
        )
    return outputs
