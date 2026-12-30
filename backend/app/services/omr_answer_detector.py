"""OpenCV MCQ answer-bubble extraction on a preprocessed OMR image."""

from dataclasses import dataclass
from pathlib import Path

import cv2
import numpy as np

from app.services.omr_roll_detector import (
    BubbleGrid,
    _calibrate_thresholds,
    _cluster_into_grids,
    _detect_bubbles,
    _measure_fill,
    _pick_roll_grid,
)

OPTION_LABELS = ("A", "B", "C", "D", "E", "F")


class OMRAnswerDetectionError(ValueError):
    """Raised when answers cannot be extracted from a processed OMR image."""


@dataclass(frozen=True)
class DetectedAnswerRow:
    question_number: int
    selected_options: list[str]
    status: str  # "valid" | "blank" | "multiple_marked" | "uncertain"
    uncertain_options: list[str]


@dataclass(frozen=True)
class AnswerDetectionResult:
    bubbles_detected: int
    answers: dict[int, DetectedAnswerRow]
    issues: list[str]


def _pick_answer_grids(
    grids: list[BubbleGrid],
    roll_grid: BubbleGrid | None,
    img_h: int,
) -> list[BubbleGrid]:
    # Exclude the roll-number digit grid and any 13/26-row letter grids
    answer_grids: list[BubbleGrid] = []
    for g in grids:
        if roll_grid is not None and g is roll_grid:
            continue
        if g.num_rows in (13, 26):
            continue
        if not (2 <= g.num_cols <= 6):
            continue
        # Skip secondary upper-band 10-row numeric ID grids (e.g. subject code digits)
        if g.num_rows == 10 and g.y_max < img_h * 0.56:
            has_lower = any(o.y_min > g.y_max + g.med_r * 1.2 for o in grids if o is not g)
            if has_lower:
                continue
        answer_grids.append(g)

    # Order left-to-right within each vertical band (Q1-Q10 left, Q11-Q20 right)
    band_height = max(1.0, img_h * 0.35)
    answer_grids.sort(key=lambda g: (round(g.y_min / band_height), g.x_min))
    return answer_grids


def detect_answers_from_processed_image(processed_path: Path) -> AnswerDetectionResult:
    """Extract selected MCQ options (including blanks and multiple marks) from a processed image."""
    if not processed_path.is_file():
        raise OMRAnswerDetectionError(f"Processed OMR image not found: {processed_path}")

    raw_bytes = processed_path.read_bytes()
    if not raw_bytes:
        raise OMRAnswerDetectionError("Processed OMR image file is empty.")

    arr = np.frombuffer(raw_bytes, dtype=np.uint8)
    gray = cv2.imdecode(arr, cv2.IMREAD_GRAYSCALE)
    if gray is None or gray.size == 0:
        raise OMRAnswerDetectionError("Processed OMR image could not be decoded.")

    _, binary_inv = cv2.threshold(gray, 127, 255, cv2.THRESH_BINARY_INV)
    bubbles = _detect_bubbles(binary_inv)
    if len(bubbles) < 4:
        raise OMRAnswerDetectionError("Not enough OMR bubbles detected on the processed image.")

    ratios = [_measure_fill(binary_inv, b) for b in bubbles]
    empty_max, filled_min = _calibrate_thresholds(ratios)

    grids = _cluster_into_grids(bubbles)
    if not grids:
        raise OMRAnswerDetectionError("Could not group detected bubbles into answer rows.")

    roll_grid = _pick_roll_grid(grids, gray.shape[0], binary_inv, filled_min)
    answer_grids = _pick_answer_grids(grids, roll_grid, gray.shape[0])
    if not answer_grids:
        raise OMRAnswerDetectionError("No question-answer bubble blocks were found on the sheet.")

    answers: dict[int, DetectedAnswerRow] = {}
    issues: list[str] = []
    q_num = 1

    for grid in answer_grids:
        for run in grid.rows:
            labels = OPTION_LABELS[: run.num_cols]
            filled: list[str] = []
            uncertain: list[str] = []
            for idx, bubble in enumerate(run.bubbles):
                ratio = _measure_fill(binary_inv, bubble)
                if ratio >= filled_min:
                    filled.append(labels[idx])
                elif ratio >= empty_max:
                    uncertain.append(labels[idx])

            if len(filled) >= 2:
                status = "multiple_marked"
                issues.append(f"Q{q_num}: multiple options marked ({', '.join(filled)}).")
            elif len(filled) == 1:
                status = "uncertain" if uncertain else "valid"
                if uncertain:
                    issues.append(f"Q{q_num}: uncertain secondary mark ({', '.join(uncertain)}).")
            elif uncertain:
                status = "uncertain"
                issues.append(f"Q{q_num}: uncertain mark ({', '.join(uncertain)}).")
            else:
                status = "blank"

            answers[q_num] = DetectedAnswerRow(
                question_number=q_num,
                selected_options=filled,
                status=status,
                uncertain_options=uncertain,
            )
            q_num += 1

    return AnswerDetectionResult(
        bubbles_detected=len(bubbles),
        answers=answers,
        issues=issues,
    )
