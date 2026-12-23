"""Standard OMR template specification and sheet generator (AI_SCHOOL_OS_STD_V1)."""

from dataclasses import dataclass
from typing import Mapping, Optional

import cv2
import numpy as np

TEMPLATE_ID = "AI_SCHOOL_OS_STD_V1"
CANVAS_WIDTH = 1400
CANVAS_HEIGHT = 1800

FIDUCIAL_SIZE = 48
FIDUCIAL_CENTERS: tuple[tuple[int, int], ...] = (
    (64, 64),
    (1336, 64),
    (1336, 1736),
    (64, 1736),
)

ORIENTATION_MARKER_CENTER = (134, 64)
ORIENTATION_MARKER_SIZE = 28

ROLL_DIGITS = tuple(str(d) for d in range(10))
SUBJECT_LETTERS = tuple(chr(c) for c in range(ord("A"), ord("Z") + 1))
ANSWER_OPTIONS = ("A", "B", "C", "D")
TOTAL_QUESTIONS = 20

ROLL_COLUMNS_X = (155, 225, 295, 365)
ROLL_START_Y = 275
ROLL_ROW_PITCH = 45
ROLL_BUBBLE_RADIUS = 15

SUBJECT_LETTER_PAIRS_X = (
    (530, 595),
    (695, 760),
    (860, 925),
)
SUBJECT_LETTER_START_Y = 262
SUBJECT_LETTER_ROW_PITCH = 36
SUBJECT_LETTER_RADIUS = 12

SUBJECT_DIGIT_COLS_X = (1045, 1145)
SUBJECT_DIGIT_START_Y = 275
SUBJECT_DIGIT_ROW_PITCH = 45
SUBJECT_DIGIT_RADIUS = 14

ANSWER_LEFT_OPTIONS_X = (235, 330, 425, 520)
ANSWER_RIGHT_OPTIONS_X = (835, 930, 1025, 1120)
ANSWER_START_Y = 885
ANSWER_ROW_PITCH = 76
ANSWER_BUBBLE_RADIUS = 17


@dataclass(frozen=True)
class BubbleTarget:
    label: str
    cx: int
    cy: int
    radius: int


def get_roll_number_grid() -> list[list[BubbleTarget]]:
    """Return 4 digit columns (D1..D4), each containing 10 bubble targets (0..9)."""
    return [
        [
            BubbleTarget(
                label=digit,
                cx=cx,
                cy=ROLL_START_Y + row * ROLL_ROW_PITCH,
                radius=ROLL_BUBBLE_RADIUS,
            )
            for row, digit in enumerate(ROLL_DIGITS)
        ]
        for cx in ROLL_COLUMNS_X
    ]


def get_subject_code_grid() -> list[list[BubbleTarget]]:
    """Return 5 positions: 3 letter positions (A-Z) and 2 digit positions (0-9)."""
    positions: list[list[BubbleTarget]] = []

    for left_x, right_x in SUBJECT_LETTER_PAIRS_X:
        positions.append(
            [
                BubbleTarget(
                    label=letter,
                    cx=left_x if idx < 13 else right_x,
                    cy=SUBJECT_LETTER_START_Y + (idx % 13) * SUBJECT_LETTER_ROW_PITCH,
                    radius=SUBJECT_LETTER_RADIUS,
                )
                for idx, letter in enumerate(SUBJECT_LETTERS)
            ]
        )

    for cx in SUBJECT_DIGIT_COLS_X:
        positions.append(
            [
                BubbleTarget(
                    label=digit,
                    cx=cx,
                    cy=SUBJECT_DIGIT_START_Y + row * SUBJECT_DIGIT_ROW_PITCH,
                    radius=SUBJECT_DIGIT_RADIUS,
                )
                for row, digit in enumerate(ROLL_DIGITS)
            ]
        )

    return positions


def get_question_answer_grid() -> dict[int, list[BubbleTarget]]:
    """Return mapping of question number (1..20) -> 4 option BubbleTargets (A..D)."""
    questions: dict[int, list[BubbleTarget]] = {}
    for q_idx in range(TOTAL_QUESTIONS):
        q_num = q_idx + 1
        row = q_idx % 10
        xs = ANSWER_LEFT_OPTIONS_X if q_idx < 10 else ANSWER_RIGHT_OPTIONS_X
        cy = ANSWER_START_Y + row * ANSWER_ROW_PITCH
        questions[q_num] = [
            BubbleTarget(label=opt, cx=xs[opt_idx], cy=cy, radius=ANSWER_BUBBLE_RADIUS)
            for opt_idx, opt in enumerate(ANSWER_OPTIONS)
        ]
    return questions


def _draw_filled_square(img: np.ndarray, center: tuple[int, int], size: int) -> None:
    half = size // 2
    cx, cy = center
    cv2.rectangle(img, (cx - half, cy - half), (cx + half, cy + half), (15, 15, 15), -1)


def _fill_bubble(img: np.ndarray, target: BubbleTarget, intensity: int = 22) -> None:
    cv2.circle(img, (target.cx, target.cy), max(2, target.radius - 2), (intensity, intensity, intensity), -1)


def render_omr_sheet(
    roll_number: Optional[str] = None,
    subject_code: Optional[str] = None,
    answers: Optional[Mapping[int, Optional[str | list[str]]]] = None,
    include_fiducials: bool = True,
) -> np.ndarray:
    """Render a standard AI School OS OMR sheet (blank or filled for tests/samples)."""
    sheet = np.full((CANVAS_HEIGHT, CANVAS_WIDTH, 3), 255, dtype=np.uint8)
    font = cv2.FONT_HERSHEY_SIMPLEX
    border_color = (60, 60, 60)
    text_color = (30, 30, 30)
    bubble_outline = (45, 45, 45)

    if include_fiducials:
        for center in FIDUCIAL_CENTERS:
            _draw_filled_square(sheet, center, FIDUCIAL_SIZE)
        _draw_filled_square(sheet, ORIENTATION_MARKER_CENTER, ORIENTATION_MARKER_SIZE)

    cv2.putText(sheet, "AI SCHOOL OS - STANDARD OMR SHEET (V1)", (215, 76), font, 1.15, text_color, 2, cv2.LINE_AA)
    cv2.putText(
        sheet,
        "Shade bubbles completely with dark pen/pencil. Avoid stray marks.",
        (215, 118),
        font,
        0.62,
        (90, 90, 90),
        1,
        cv2.LINE_AA,
    )

    # Roll Number Section
    cv2.rectangle(sheet, (90, 165), (430, 740), border_color, 2)
    cv2.putText(sheet, "ROLL NUMBER", (110, 198), font, 0.72, text_color, 2, cv2.LINE_AA)
    for col_idx, cx in enumerate(ROLL_COLUMNS_X):
        cv2.putText(sheet, f"D{col_idx + 1}", (cx - 14, 236), font, 0.52, text_color, 1, cv2.LINE_AA)
    for row_idx, digit in enumerate(ROLL_DIGITS):
        cy = ROLL_START_Y + row_idx * ROLL_ROW_PITCH
        cv2.putText(sheet, digit, (112, cy + 6), font, 0.55, text_color, 1, cv2.LINE_AA)

    for col_idx, col_targets in enumerate(get_roll_number_grid()):
        selected_digit = roll_number[col_idx] if roll_number and col_idx < len(roll_number) else None
        for target in col_targets:
            cv2.circle(sheet, (target.cx, target.cy), target.radius, bubble_outline, 2, cv2.LINE_AA)
            if selected_digit == target.label:
                _fill_bubble(sheet, target)

    # Subject Code Section
    cv2.rectangle(sheet, (465, 165), (1310, 740), border_color, 2)
    cv2.putText(sheet, "SUBJECT CODE (e.g. MAT01)", (485, 198), font, 0.72, text_color, 2, cv2.LINE_AA)
    for idx, (lx, rx) in enumerate(SUBJECT_LETTER_PAIRS_X):
        cv2.putText(sheet, f"L{idx + 1}", ((lx + rx) // 2 - 12, 230), font, 0.52, text_color, 1, cv2.LINE_AA)
    for idx, dx in enumerate(SUBJECT_DIGIT_COLS_X):
        cv2.putText(sheet, f"D{idx + 1}", (dx - 14, 236), font, 0.52, text_color, 1, cv2.LINE_AA)

    for pos_idx, pos_targets in enumerate(get_subject_code_grid()):
        selected_char = subject_code[pos_idx] if subject_code and pos_idx < len(subject_code) else None
        for target in pos_targets:
            label_x = target.cx - target.radius - (16 if pos_idx < 3 else 20)
            cv2.putText(sheet, target.label, (label_x, target.cy + 5), font, 0.45, text_color, 1, cv2.LINE_AA)
            cv2.circle(sheet, (target.cx, target.cy), target.radius, bubble_outline, 2, cv2.LINE_AA)
            if selected_char == target.label:
                _fill_bubble(sheet, target)

    # Question Answers Section
    cv2.rectangle(sheet, (90, 775), (1310, 1695), border_color, 2)
    cv2.putText(sheet, "ANSWERS (QUESTIONS 1 - 20)", (110, 808), font, 0.72, text_color, 2, cv2.LINE_AA)
    for xs in (ANSWER_LEFT_OPTIONS_X, ANSWER_RIGHT_OPTIONS_X):
        for opt_idx, opt in enumerate(ANSWER_OPTIONS):
            cv2.putText(sheet, opt, (xs[opt_idx] - 7, 845), font, 0.62, text_color, 2, cv2.LINE_AA)

    for q_num, targets in get_question_answer_grid().items():
        num_x = 128 if q_num <= 10 else 728
        cv2.putText(sheet, f"{q_num:02d}", (num_x, targets[0].cy + 6), font, 0.62, text_color, 2, cv2.LINE_AA)
        raw_choice = answers.get(q_num) if answers else None
        chosen_set = set(raw_choice) if isinstance(raw_choice, list) else ({raw_choice} if raw_choice else set())
        for target in targets:
            cv2.circle(sheet, (target.cx, target.cy), target.radius, bubble_outline, 2, cv2.LINE_AA)
            if target.label in chosen_set:
                _fill_bubble(sheet, target)

    return sheet
