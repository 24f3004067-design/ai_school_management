"""Unified OMR extraction pipeline: standard fiducial template + layout-agnostic fallback."""

import re
from dataclasses import dataclass

from app.services.omr.aligner import OMRAlignmentError, align_standard_sheet
from app.services.omr.bubble_detector import evaluate_bubble_group
from app.services.omr.generic_extractor import GenericOMRError, extract_generic_omr
from app.services.omr.loader import LoadedSheetPage, OMRLoadError, load_omr_pages
from app.services.omr.preprocessor import preprocess_sheet
from app.services.omr.template import (
    get_question_answer_grid,
    get_roll_number_grid,
    get_subject_code_grid,
)


STD_ROLL_PATTERN = re.compile(r"^\d{4}$")
STD_SUBJECT_PATTERN = re.compile(r"^[A-Z]{3}\d{2}$")


@dataclass
class SheetExtractionResult:
    filename: str
    page: int
    status: str  # "success" | "review_required" | "error"
    extraction_mode: str | None  # "standard_template" | "generic_layout" | None
    roll_number: str | None
    subject_code: str | None
    answers: dict[str, list[str]]
    multiple_marked_questions: list[str]
    blank_questions: list[str]
    uncertain_questions: list[str]
    review_required: bool
    issues: list[str]
    rotation_applied: int


def _extract_id_standard(binary_inv, columns, label_prefix: str, pattern: re.Pattern) -> tuple[str | None, list[str]]:
    chars: list[str] = []
    issues: list[str] = []
    for idx, col in enumerate(columns, start=1):
        decision = evaluate_bubble_group(binary_inv, col, allow_multiple=False)
        if decision.status == "valid" and len(decision.selected_options) == 1:
            chars.append(decision.selected_options[0])
        else:
            chars.append("?")
            if decision.status == "multiple":
                issues.append(f"{label_prefix} position {idx}: multiple marked ({', '.join(decision.selected_options)}).")
            elif decision.status == "uncertain":
                issues.append(f"{label_prefix} position {idx}: uncertain mark ({', '.join(decision.uncertain_options)}).")
            else:
                issues.append(f"{label_prefix} position {idx}: blank bubble column.")

    value = "".join(chars)
    valid = bool(pattern.match(value)) and not issues
    return (value if valid else None), issues


def _extract_via_standard_template(page: LoadedSheetPage) -> SheetExtractionResult:
    aligned = align_standard_sheet(page.image_bgr)
    preprocessed = preprocess_sheet(aligned.image_bgr)
    binary_inv = preprocessed.binary_inv

    roll_number, roll_issues = _extract_id_standard(
        binary_inv, get_roll_number_grid(), "Roll number", STD_ROLL_PATTERN
    )
    subject_code, subj_issues = _extract_id_standard(
        binary_inv, get_subject_code_grid(), "Subject code", STD_SUBJECT_PATTERN
    )

    answers: dict[str, list[str]] = {}
    multiple_marked: list[str] = []
    blank_questions: list[str] = []
    uncertain_questions: list[str] = []
    ans_issues: list[str] = []

    for q_num, targets in get_question_answer_grid().items():
        key = str(q_num)
        decision = evaluate_bubble_group(binary_inv, targets, allow_multiple=True)
        answers[key] = decision.selected_options

        if decision.status == "multiple":
            multiple_marked.append(key)
            ans_issues.append(f"Question {q_num}: multiple options selected ({', '.join(decision.selected_options)}).")
        elif decision.status == "uncertain":
            uncertain_questions.append(key)
            ans_issues.append(f"Question {q_num}: uncertain bubble mark ({', '.join(decision.uncertain_options)}).")
        elif decision.status == "blank":
            blank_questions.append(key)
            ans_issues.append(f"Question {q_num}: blank answer.")

    issues = [*roll_issues, *subj_issues, *ans_issues]
    review_required = bool(issues) or roll_number is None or subject_code is None

    return SheetExtractionResult(
        filename=page.filename,
        page=page.page_number,
        status="review_required" if review_required else "success",
        extraction_mode="standard_template",
        roll_number=roll_number,
        subject_code=subject_code,
        answers=answers,
        multiple_marked_questions=multiple_marked,
        blank_questions=blank_questions,
        uncertain_questions=uncertain_questions,
        review_required=review_required,
        issues=issues,
        rotation_applied=aligned.rotation_applied, 
    )
 

def process_loaded_page(page: LoadedSheetPage) -> SheetExtractionResult:
    """Try the standard fiducial template first; fall back to layout-agnostic detection."""
    try:
        return _extract_via_standard_template(page)
    except OMRAlignmentError:
        pass

    try:
        generic = extract_generic_omr(page.image_bgr)
        review_required = (
            bool(generic.issues) or generic.roll_number is None or generic.subject_code is None
        )
        return SheetExtractionResult(
            filename=page.filename,
            page=page.page_number,
            status="review_required" if review_required else "success",
            extraction_mode="generic_layout",
            roll_number=generic.roll_number,
            subject_code=generic.subject_code,
            answers=generic.answers,
            multiple_marked_questions=generic.multiple_marked_questions,
            blank_questions=generic.blank_questions,
            uncertain_questions=generic.uncertain_questions,
            review_required=review_required,
            issues=generic.issues,
            rotation_applied=generic.rotation_applied,
        )
    except GenericOMRError as exc:
        return SheetExtractionResult(
            filename=page.filename,
            page=page.page_number,
            status="error",
            extraction_mode=None,
            roll_number=None,
            subject_code=None,
            answers={},
            multiple_marked_questions=[],
            blank_questions=[],
            uncertain_questions=[],
            review_required=True,
            issues=[str(exc)],
            rotation_applied=0,
        )


def process_uploaded_file(filename: str, raw_bytes: bytes) -> list[SheetExtractionResult]:
    """Decode any supported image or PDF file and extract OMR data from every page."""
    try:
        pages = load_omr_pages(filename, raw_bytes)
    except OMRLoadError as exc:
        return [
            SheetExtractionResult(
                filename=filename,
                page=1,
                status="error",
                extraction_mode=None,
                roll_number=None,
                subject_code=None,
                answers={},
                multiple_marked_questions=[],
                blank_questions=[],
                uncertain_questions=[],
                review_required=True,
                issues=[str(exc)],
                rotation_applied=0,
            )
        ]

    return [process_loaded_page(page) for page in pages]
