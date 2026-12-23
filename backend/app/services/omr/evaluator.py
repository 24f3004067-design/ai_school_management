"""Deterministic answer comparison and scoring engine (no OpenCV, no LLM)."""

from dataclasses import dataclass
from decimal import Decimal, ROUND_HALF_UP


def _q2(value: Decimal) -> Decimal:
    return value.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


@dataclass(frozen=True)
class EvaluatedQuestion:
    question_number: int
    detected_option: str | None
    detected_status: str  # "valid" | "blank" | "multiple_marked" | "uncertain"
    marked_options: list[str]
    corrected_option: str | None
    correct_option: str
    is_correct: bool | None  # True = ✓, False = ✕, None = —
    marks_awarded: Decimal


@dataclass(frozen=True)
class EvaluationSummary:
    total_questions: int
    correct_count: int
    incorrect_count: int
    unanswered_count: int
    marks_obtained: Decimal
    max_marks: Decimal
    percentage: Decimal
    needs_review: bool
    questions: list[EvaluatedQuestion]


def result_symbol(is_correct: bool | None) -> str:
    if is_correct is True:
        return "✓"
    if is_correct is False:
        return "✕"
    return "—"


def evaluate_against_master_key(
    *,
    student_answers: dict[str, list[str]],
    uncertain_questions: set[str],
    master_key: dict[int, str],
    marks_per_correct: Decimal,
    negative_marks: Decimal,
    corrected_answers: dict[int, str] | None = None,
) -> EvaluationSummary:
    """Compare extracted student answers against the verified master answer key."""
    total_questions = len(master_key)
    correct_count = 0
    incorrect_count = 0
    unanswered_count = 0
    marks_obtained = Decimal("0.00")
    needs_review = False
    evaluated_rows: list[EvaluatedQuestion] = []

    corrected_map = corrected_answers or {}

    for q_num in sorted(master_key.keys()):
        q_key = str(q_num)
        correct_opt = master_key[q_num].strip().upper()
        marked = [opt.strip().upper() for opt in student_answers.get(q_key, []) if opt.strip()]

        if len(marked) >= 2:
            detected_status = "multiple_marked"
            detected_opt = None
            needs_review = True
        elif q_key in uncertain_questions:
            detected_status = "uncertain"
            detected_opt = None
            needs_review = True
        elif len(marked) == 1:
            detected_status = "valid"
            detected_opt = marked[0]
        else:
            detected_status = "blank"
            detected_opt = None

        corrected_opt = corrected_map.get(q_num)
        if corrected_opt:
            corrected_opt = corrected_opt.strip().upper()

        effective_opt = corrected_opt or detected_opt

        if effective_opt is None:
            if detected_status == "multiple_marked":
                # Invalid multi-mark counts as incorrect (0 marks awarded, flagged for review)
                is_correct: bool | None = False
                awarded = Decimal("0.00")
                incorrect_count += 1
            else:
                is_correct = None
                awarded = Decimal("0.00")
                unanswered_count += 1
        elif effective_opt == correct_opt:
            is_correct = True
            awarded = _q2(marks_per_correct)
            correct_count += 1
        else:
            is_correct = False
            awarded = _q2(-negative_marks) if negative_marks > 0 else Decimal("0.00")
            incorrect_count += 1

        marks_obtained += awarded
        evaluated_rows.append(
            EvaluatedQuestion(
                question_number=q_num,
                detected_option=detected_opt,
                detected_status=detected_status,
                marked_options=marked,
                corrected_option=corrected_opt,
                correct_option=correct_opt,
                is_correct=is_correct,
                marks_awarded=awarded,
            )
        )

    marks_obtained = _q2(marks_obtained)
    max_marks = _q2(Decimal(total_questions) * marks_per_correct)
    if max_marks > 0:
        pct = max(Decimal("0.00"), min(Decimal("100.00"), _q2((marks_obtained / max_marks) * Decimal("100"))))
    else:
        pct = Decimal("0.00")

    return EvaluationSummary(
        total_questions=total_questions,
        correct_count=correct_count,
        incorrect_count=incorrect_count,
        unanswered_count=unanswered_count,
        marks_obtained=marks_obtained,
        max_marks=max_marks,
        percentage=pct,
        needs_review=needs_review,
        questions=evaluated_rows,
    )
