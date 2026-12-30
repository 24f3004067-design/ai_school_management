"""Deterministic Exam Intelligence analytics computed from real Supabase evaluation data."""

from collections import defaultdict
from decimal import Decimal, ROUND_HALF_UP

from sqlalchemy.orm import Session, joinedload

from app.models.authmodel import User
from app.models.exam_result import ExamResult
from app.models.master_answer_key import MasterAnswerKey
from app.models.omr_submission import OMRSubmission
from app.models.student import Student
from app.models.student_answer import StudentAnswer
from app.services.exam_service import _ensure_exam_access, _get_exam_model
from app.services.omr_evaluator import _parse_correct_options

PASS_THRESHOLD_PCT = 40.0
SUPPORT_THRESHOLD_PCT = 50.0


def _round2(value: float) -> float:
    return float(Decimal(str(value)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))


def _difficulty_label(accuracy_pct: float) -> str:
    if accuracy_pct >= 75.0:
        return "Easy"
    if accuracy_pct >= 45.0:
        return "Medium"
    return "Hard"


def _gap_level(accuracy_pct: float) -> str:
    if accuracy_pct < 50.0:
        return "High"
    if accuracy_pct < 75.0:
        return "Medium"
    return "Low"


def compute_exam_intelligence(exam_id: int, current_user: User, db: Session) -> dict:
    exam = _get_exam_model(exam_id, db)
    _ensure_exam_access(exam, current_user)

    answer_keys = (
        db.query(MasterAnswerKey)
        .filter(MasterAnswerKey.exam_id == exam_id)
        .order_by(MasterAnswerKey.question_number)
        .all()
    )
    max_marks = _round2(sum(float(k.marks) for k in answer_keys))

    results = (
        db.query(ExamResult, Student)
        .join(Student, Student.id == ExamResult.student_id)
        .options(joinedload(Student.user))
        .filter(ExamResult.exam_id == exam_id)
        .order_by(ExamResult.percentage.desc(), ExamResult.total_marks.desc(), Student.roll_number)
        .all()
    )

    total_students = len(results)
    if total_students > 0:
        marks_list = [float(r.total_marks or 0) for r, _ in results]
        pct_list = [float(r.percentage or 0) for r, _ in results]
        avg_marks = _round2(sum(marks_list) / total_students)
        avg_pct = _round2(sum(pct_list) / total_students)
        highest_marks = _round2(max(marks_list))
        lowest_marks = _round2(min(marks_list))
        pass_count = sum(1 for p in pct_list if p >= PASS_THRESHOLD_PCT)
        fail_count = total_students - pass_count
        pass_rate = _round2((pass_count / total_students) * 100.0)
    else:
        avg_marks = avg_pct = highest_marks = lowest_marks = pass_rate = 0.0
        pass_count = fail_count = 0

    # Score distribution buckets
    buckets = [
        {"range": "0-39%", "count": 0},
        {"range": "40-59%", "count": 0},
        {"range": "60-79%", "count": 0},
        {"range": "80-100%", "count": 0},
    ]
    for r, _ in results:
        p = float(r.percentage or 0)
        if p < 40:
            buckets[0]["count"] += 1
        elif p < 60:
            buckets[1]["count"] += 1
        elif p < 80:
            buckets[2]["count"] += 1
        else:
            buckets[3]["count"] += 1

    # Question-wise, chapter-wise, and concept-wise metrics from student_answers
    sa_rows = (
        db.query(StudentAnswer)
        .join(OMRSubmission, OMRSubmission.id == StudentAnswer.submission_id)
        .filter(OMRSubmission.exam_id == exam_id)
        .all()
    )
    by_key: dict[int, list[StudentAnswer]] = defaultdict(list)
    for sa in sa_rows:
        by_key[sa.answer_key_id].append(sa)

    question_analytics: list[dict] = []
    chapter_stats: dict[str, dict] = defaultdict(
        lambda: {"questions": 0, "correct": 0, "attempts": 0}
    )
    concept_stats: dict[str, dict] = defaultdict(
        lambda: {"chapter": "", "questions": 0, "correct": 0, "attempts": 0}
    )

    for key in answer_keys:
        rows = by_key.get(key.id, [])
        expected = _parse_correct_options(key.correct_answer)
        correct = 0
        incorrect = 0
        unanswered = 0
        for sa in rows:
            if not sa.selected_answer:
                unanswered += 1
            elif _parse_correct_options(sa.selected_answer) == expected:
                correct += 1
            else:
                incorrect += 1
        attempts = len(rows)
        accuracy = _round2((correct / attempts) * 100.0) if attempts > 0 else 0.0

        question_analytics.append(
            {
                "question_number": key.question_number,
                "correct_answer": key.correct_answer,
                "chapter": key.chapter or "General",
                "concept": key.concept or "General",
                "marks": float(key.marks),
                "attempts": attempts,
                "correct_count": correct,
                "incorrect_count": incorrect,
                "unanswered_count": unanswered,
                "accuracy_percentage": accuracy,
                "difficulty": _difficulty_label(accuracy) if attempts > 0 else "No data",
            }
        )

        ch = key.chapter or "General"
        chapter_stats[ch]["questions"] += 1
        chapter_stats[ch]["correct"] += correct
        chapter_stats[ch]["attempts"] += attempts

        co = key.concept or "General"
        concept_stats[co]["chapter"] = ch
        concept_stats[co]["questions"] += 1
        concept_stats[co]["correct"] += correct
        concept_stats[co]["attempts"] += attempts

    chapter_gaps: list[dict] = []
    for ch, st in chapter_stats.items():
        acc = _round2((st["correct"] / st["attempts"]) * 100.0) if st["attempts"] > 0 else 0.0
        chapter_gaps.append(
            {
                "chapter": ch,
                "questions_count": st["questions"],
                "correct_count": st["correct"],
                "total_attempts": st["attempts"],
                "accuracy_percentage": acc,
                "gap_level": _gap_level(acc) if st["attempts"] > 0 else "Low",
            }
        )
    chapter_gaps.sort(key=lambda x: (x["accuracy_percentage"], x["chapter"]))

    concept_gaps: list[dict] = []
    for co, st in concept_stats.items():
        acc = _round2((st["correct"] / st["attempts"]) * 100.0) if st["attempts"] > 0 else 0.0
        concept_gaps.append(
            {
                "concept": co,
                "chapter": st["chapter"],
                "questions_count": st["questions"],
                "correct_count": st["correct"],
                "total_attempts": st["attempts"],
                "accuracy_percentage": acc,
                "gap_level": _gap_level(acc) if st["attempts"] > 0 else "Low",
            }
        )
    concept_gaps.sort(key=lambda x: (x["accuracy_percentage"], x["concept"]))

    def _serialize_student_row(res: ExamResult, stu: Student) -> dict:
        return {
            "student_id": stu.id,
            "roll_number": stu.roll_number,
            "username": stu.user.username if stu.user else "",
            "email": stu.user.email if stu.user else "",
            "total_marks": float(res.total_marks or 0),
            "max_marks": max_marks,
            "percentage": float(res.percentage or 0),
        }

    top_performers = [_serialize_student_row(r, s) for r, s in results[:5]]
    needs_support = [
        _serialize_student_row(r, s)
        for r, s in reversed(results)
        if float(r.percentage or 0) < SUPPORT_THRESHOLD_PCT
    ][:10]

    # Rule-based teacher recommendations grounded in actual metrics
    recommendations: list[str] = []
    if total_students == 0:
        recommendations.append(
            "No evaluated student results yet. Upload, process, identify, and evaluate OMR sheets to unlock exam intelligence."
        )
    else:
        if chapter_gaps:
            weak_ch = chapter_gaps[0]
            if weak_ch["accuracy_percentage"] < 75.0:
                recommendations.append(
                    f"Prioritize revision on chapter '{weak_ch['chapter']}' ({weak_ch['accuracy_percentage']}% accuracy across {weak_ch['total_attempts']} attempt(s))."
                )
        if concept_gaps:
            weak_co = concept_gaps[0]
            if weak_co["accuracy_percentage"] < 70.0:
                recommendations.append(
                    f"Schedule targeted practice on concept '{weak_co['concept']}' under '{weak_co['chapter']}' ({weak_co['accuracy_percentage']}% accuracy)."
                )
        attempted_q = [q for q in question_analytics if q["attempts"] > 0]
        if attempted_q:
            hardest_q = min(attempted_q, key=lambda q: q["accuracy_percentage"])
            if hardest_q["accuracy_percentage"] < 60.0:
                recommendations.append(
                    f"Review Q{hardest_q['question_number']} ({hardest_q['concept']}) in class — only {hardest_q['accuracy_percentage']}% answered correctly."
                )
        if needs_support:
            recommendations.append(
                f"Offer remedial mentoring to {len(needs_support)} student(s) scoring below {int(SUPPORT_THRESHOLD_PCT)}%."
            )
        if not recommendations:
            recommendations.append(
                "Strong overall performance across all chapters and concepts. Consider introducing higher-order challenge questions."
            )

    return {
        "exam_id": exam.id,
        "exam_title": exam.title,
        "subject": exam.subject,
        "class_name": exam.class_name,
        "exam_status": exam.status,
        "question_count": len(answer_keys),
        "total_students_evaluated": total_students,
        "max_marks": max_marks,
        "average_marks": avg_marks,
        "average_percentage": avg_pct,
        "highest_marks": highest_marks,
        "lowest_marks": lowest_marks,
        "pass_count": pass_count,
        "fail_count": fail_count,
        "pass_rate": pass_rate,
        "score_distribution": buckets,
        "chapter_gaps": chapter_gaps,
        "concept_gaps": concept_gaps,
        "question_analytics": question_analytics,
        "top_performers": top_performers,
        "needs_support": needs_support,
        "recommendations": recommendations,
    }
