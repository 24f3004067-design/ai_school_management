"""Deterministic comparison of extracted OMR answers against MasterAnswerKey rows."""

from dataclasses import dataclass
from decimal import Decimal, ROUND_HALF_UP

from app.models.master_answer_key import MasterAnswerKey
from app.services.omr_answer_detector import DetectedAnswerRow


def _q2(value: Decimal) -> Decimal:
    return value.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def _parse_correct_options(correct_answer: str) -> set[str]:
    return {
        part.strip().upper()
        for part in correct_answer.replace(" ", "").split(",")
        if part.strip()
    }


@dataclass(frozen=True)
class EvaluatedItem:
    answer_key_id: int
    question_number: int
    selected_answer: str | None
    selected_options: list[str]
    correct_answer: str
    detection_status: str
    is_correct: bool | None  # True = ✓, False = ✕, None = —
    result_symbol: str
    marks_obtained: Decimal
    max_marks: Decimal
    chapter: str | None
    concept: str | None


@dataclass(frozen=True)
class EvaluationResult:
    total_questions: int
    correct_count: int
    incorrect_count: int
    unanswered_count: int
    total_marks: Decimal
    max_marks: Decimal
    percentage: Decimal
    items: list[EvaluatedItem]


def evaluate_answers_against_keys(
    detected_answers: dict[int, DetectedAnswerRow],
    answer_keys: list[MasterAnswerKey],
) -> EvaluationResult:
    """Score extracted MCQ answers against database MasterAnswerKey entries."""
    ordered_keys = sorted(answer_keys, key=lambda k: k.question_number)

    correct_count = 0
    incorrect_count = 0
    unanswered_count = 0
    total_marks = Decimal("0.00")
    max_marks = Decimal("0.00")
    items: list[EvaluatedItem] = []

    for key in ordered_keys:
        key_max = _q2(Decimal(str(key.marks)))
        max_marks += key_max
        expected_set = _parse_correct_options(key.correct_answer)

        detected = detected_answers.get(key.question_number)
        selected_options = list(detected.selected_options) if detected else []
        detection_status = detected.status if detected else "blank"
        selected_text = ",".join(selected_options)[:10] if selected_options else None

        if not selected_options:
            is_correct: bool | None = None
            symbol = "—"
            awarded = Decimal("0.00")
            unanswered_count += 1
        elif set(selected_options) == expected_set:
            is_correct = True
            symbol = "✓"
            awarded = key_max
            correct_count += 1
        else:
            is_correct = False
            symbol = "✕"
            awarded = Decimal("0.00")
            incorrect_count += 1

        total_marks += awarded
        items.append(
            EvaluatedItem(
                answer_key_id=key.id,
                question_number=key.question_number,
                selected_answer=selected_text,
                selected_options=selected_options,
                correct_answer=key.correct_answer.strip().upper(),
                detection_status=detection_status,
                is_correct=is_correct,
                result_symbol=symbol,
                marks_obtained=awarded,
                max_marks=key_max,
                chapter=key.chapter,
                concept=key.concept,
            )
        )

    total_marks = _q2(total_marks)
    max_marks = _q2(max_marks)
    if max_marks > 0:
        percentage = _q2((total_marks / max_marks) * Decimal("100"))
    else:
        percentage = Decimal("0.00")

    return EvaluationResult(
        total_questions=len(ordered_keys),
        correct_count=correct_count,
        incorrect_count=incorrect_count,
        unanswered_count=unanswered_count,
        total_marks=total_marks,
        max_marks=max_marks,
        percentage=percentage,
        items=items,
    )
