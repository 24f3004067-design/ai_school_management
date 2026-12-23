"""Dedicated extractor for ONE master OMR answer key sheet (kept separate from student extraction)."""

import hashlib
from dataclasses import dataclass

import cv2

from app.services.omr.loader import OMRLoadError, load_omr_pages
from app.services.omr.pipeline import process_loaded_page


class MasterExtractionError(ValueError):
    """Raised when a master OMR answer sheet cannot be loaded or processed."""


@dataclass(frozen=True)
class MasterExtractionOutput:
    filename: str
    file_sha256: str
    extraction_mode: str | None
    detected_subject_code: str | None
    subject_code_matches: bool
    # Explicitly separated metadata; NEVER stored in student_profiles or omr_submissions
    ignored_roll_marker: str | None
    rotation_applied: int
    detected_answers: dict[str, list[str]]
    blank_questions: list[str]
    multiple_marked_questions: list[str]
    uncertain_questions: list[str]
    missing_questions: list[str]
    issues: list[str]
    can_auto_confirm: bool
    preview_image_bytes: bytes


def normalize_subject_code(code: str | None) -> str:
    return (code or "").strip().upper()


def _encode_png(image_bgr) -> bytes:
    ok, buf = cv2.imencode(".png", image_bgr)
    if not ok:
        raise MasterExtractionError("Could not encode master sheet preview image.")
    return buf.tobytes()


def extract_master_answer_sheet(
    filename: str,
    raw_bytes: bytes,
    expected_subject_code: str,
    total_questions: int,
) -> MasterExtractionOutput:
    """Extract and validate a single master OMR answer sheet without confusing it with a student sheet."""
    file_sha256 = hashlib.sha256(raw_bytes).hexdigest()

    try:
        pages = load_omr_pages(filename, raw_bytes)
    except OMRLoadError as exc:
        raise MasterExtractionError(str(exc)) from exc

    if len(pages) != 1:
        raise MasterExtractionError(
            f"Upload exactly ONE master answer sheet (received {len(pages)} pages)."
        )

    page = pages[0]
    extracted = process_loaded_page(page)
    if extracted.status == "error":
        detail = extracted.issues[0] if extracted.issues else "Could not read bubbles from master sheet."
        raise MasterExtractionError(detail)

    expected_norm = normalize_subject_code(expected_subject_code)
    detected_norm = normalize_subject_code(extracted.subject_code)
    subject_code_matches = bool(detected_norm) and detected_norm == expected_norm

    detected_answers: dict[str, list[str]] = {}
    blank_questions: list[str] = []
    multiple_marked_questions: list[str] = []
    uncertain_questions: list[str] = []
    missing_questions: list[str] = []
    issues: list[str] = []

    if not detected_norm:
        issues.append(
            f"Master sheet subject code could not be read (expected '{expected_norm}')."
        )
    elif not subject_code_matches:
        issues.append(
            f"Subject code mismatch on master sheet: detected '{detected_norm}', expected '{expected_norm}'."
        )

    if extracted.roll_number:
        issues.append(
            f"Master sheet roll-grid mark '{extracted.roll_number}' was detected and will be ignored (never treated as a student roll number)."
        )

    uncertain_set = set(extracted.uncertain_questions)

    for q_num in range(1, total_questions + 1):
        key = str(q_num)
        if key not in extracted.answers:
            detected_answers[key] = []
            missing_questions.append(key)
            issues.append(f"Question {q_num}: not detected on master sheet — please select the correct option.")
            continue

        options = [opt.strip().upper() for opt in extracted.answers[key] if opt.strip()]
        detected_answers[key] = options

        if len(options) >= 2:
            multiple_marked_questions.append(key)
            issues.append(
                f"Question {q_num}: multiple options marked ({', '.join(options)}) on master sheet — select one correct option."
            )
        elif key in uncertain_set:
            uncertain_questions.append(key)
            issues.append(
                f"Question {q_num}: uncertain mark detected on master sheet — verify the correct option."
            )
        elif len(options) == 0:
            blank_questions.append(key)
            issues.append(
                f"Question {q_num}: blank on master sheet — select the correct option."
            )

    extra_questions = [
        q for q in extracted.answers.keys() if q.isdigit() and int(q) > total_questions
    ]
    if extra_questions:
        issues.append(
            f"Master sheet contains {len(extra_questions)} extra question(s) beyond exam total ({total_questions}); only Q1–Q{total_questions} will be used."
        )

    has_blocking_issue = (
        not subject_code_matches
        or bool(blank_questions)
        or bool(multiple_marked_questions)
        or bool(uncertain_questions)
        or bool(missing_questions)
    )

    preview_bytes = _encode_png(page.image_bgr)

    return MasterExtractionOutput(
        filename=page.filename,
        file_sha256=file_sha256,
        extraction_mode=extracted.extraction_mode,
        detected_subject_code=detected_norm or None,
        subject_code_matches=subject_code_matches,
        ignored_roll_marker=extracted.roll_number,
        rotation_applied=extracted.rotation_applied,
        detected_answers=detected_answers,
        blank_questions=blank_questions,
        multiple_marked_questions=multiple_marked_questions,
        uncertain_questions=uncertain_questions,
        missing_questions=missing_questions,
        issues=issues,
        can_auto_confirm=not has_blocking_issue,
        preview_image_bytes=preview_bytes,
    )
