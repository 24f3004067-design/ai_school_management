from decimal import Decimal

from fastapi import HTTPException, status
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session

from app.models.authmodel import User
from app.models.exam import Exam
from app.models.master_answer_key import MasterAnswerKey
from app.services.exam_service import _ensure_exam_access, _get_exam_model


def _clean_optional(value: str | None) -> str | None:
    if value is None:
        return None
    stripped = value.strip()
    return stripped or None


def _ensure_exam_submittable(exam: Exam) -> None:
    if exam.status not in ("draft", "rejected"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Only draft or rejected exams can be submitted (current status: '{exam.status}')",
        )


def _get_answer_key_model(answer_key_id: int, db: Session) -> MasterAnswerKey:
    item = (
        db.query(MasterAnswerKey)
        .filter(MasterAnswerKey.id == answer_key_id)
        .first()
    )
    if not item:
        raise HTTPException(status_code=404, detail="Answer key question not found")
    return item


# Add one question
def create_answer_key(exam_id: int, data, current_user: User, db: Session) -> MasterAnswerKey:
    exam = _get_exam_model(exam_id, db)
    _ensure_exam_access(exam, current_user)

    duplicate = (
        db.query(MasterAnswerKey)
        .filter(
            MasterAnswerKey.exam_id == exam_id,
            MasterAnswerKey.question_number == data.question_number,
        )
        .first()
    )
    if duplicate:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Question {data.question_number} already exists for this exam",
        )

    item = MasterAnswerKey(
        exam_id=exam_id,
        question_number=data.question_number,
        correct_answer=data.correct_answer,
        marks=data.marks,
        chapter=_clean_optional(data.chapter),
        concept=_clean_optional(data.concept),
    )
    db.add(item)
    try:
        db.commit()
        db.refresh(item)
        return item
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Question {data.question_number} already exists for this exam",
        )
    except SQLAlchemyError:
        db.rollback()
        raise HTTPException(status_code=500, detail="Failed to add answer key question")


# Add multiple questions atomically
def create_answer_keys_bulk(
    exam_id: int, data, current_user: User, db: Session
) -> list[MasterAnswerKey]:
    exam = _get_exam_model(exam_id, db)
    _ensure_exam_access(exam, current_user)

    seen: set[int] = set()
    dup_in_batch: list[int] = []
    for q in data.questions:
        if q.question_number in seen:
            dup_in_batch.append(q.question_number)
        seen.add(q.question_number)
    if dup_in_batch:
        dups = ", ".join(str(n) for n in sorted(set(dup_in_batch)))
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Duplicate question numbers in payload: {dups}",
        )

    existing_nums = {
        row[0]
        for row in db.query(MasterAnswerKey.question_number)
        .filter(
            MasterAnswerKey.exam_id == exam_id,
            MasterAnswerKey.question_number.in_(seen),
        )
        .all()
    }
    if existing_nums:
        dups = ", ".join(str(n) for n in sorted(existing_nums))
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Question numbers already exist for this exam: {dups}",
        )

    items = [
        MasterAnswerKey(
            exam_id=exam_id,
            question_number=q.question_number,
            correct_answer=q.correct_answer,
            marks=q.marks,
            chapter=_clean_optional(q.chapter),
            concept=_clean_optional(q.concept),
        )
        for q in data.questions
    ]
    db.add_all(items)
    try:
        db.commit()
        for item in items:
            db.refresh(item)
        return sorted(items, key=lambda x: x.question_number)
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="One or more question numbers already exist for this exam",
        )
    except SQLAlchemyError:
        db.rollback()
        raise HTTPException(status_code=500, detail="Failed to add answer key questions")


# Get all questions for an exam
def get_answer_keys(exam_id: int, current_user: User, db: Session) -> list[MasterAnswerKey]:
    exam = _get_exam_model(exam_id, db)
    _ensure_exam_access(exam, current_user)
    try:
        return (
            db.query(MasterAnswerKey)
            .filter(MasterAnswerKey.exam_id == exam_id)
            .order_by(MasterAnswerKey.question_number)
            .all()
        )
    except SQLAlchemyError:
        raise HTTPException(status_code=500, detail="Failed to fetch answer keys")


# Update one question
def update_answer_key(
    answer_key_id: int, data, current_user: User, db: Session
) -> MasterAnswerKey:
    item = _get_answer_key_model(answer_key_id, db)
    exam = _get_exam_model(item.exam_id, db)
    _ensure_exam_access(exam, current_user)

    updates = data.model_dump(exclude_unset=True)
    new_qnum = updates.get("question_number", item.question_number)
    if new_qnum is not None and new_qnum != item.question_number:
        duplicate = (
            db.query(MasterAnswerKey)
            .filter(
                MasterAnswerKey.exam_id == item.exam_id,
                MasterAnswerKey.question_number == new_qnum,
                MasterAnswerKey.id != item.id,
            )
            .first()
        )
        if duplicate:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Question {new_qnum} already exists for this exam",
            )
        item.question_number = new_qnum

    if "correct_answer" in updates and updates["correct_answer"] is not None:
        item.correct_answer = updates["correct_answer"]
    if "marks" in updates and updates["marks"] is not None:
        item.marks = updates["marks"]
    if "chapter" in updates:
        item.chapter = _clean_optional(updates["chapter"])
    if "concept" in updates:
        item.concept = _clean_optional(updates["concept"])

    try:
        db.commit()
        db.refresh(item)
        return item
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Duplicate question number for this exam",
        )
    except SQLAlchemyError:
        db.rollback()
        raise HTTPException(status_code=500, detail="Failed to update answer key question")


# Delete one question
def delete_answer_key(answer_key_id: int, current_user: User, db: Session) -> None:
    item = _get_answer_key_model(answer_key_id, db)
    exam = _get_exam_model(item.exam_id, db)
    _ensure_exam_access(exam, current_user)

    try:
        db.delete(item)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot delete question linked to student answers",
        )
    except SQLAlchemyError:
        db.rollback()
        raise HTTPException(status_code=500, detail="Failed to delete answer key question")


# Submit exam + answer keys for admin approval
def submit_answer_keys_for_approval(
    exam_id: int, current_user: User, db: Session
) -> dict:
    exam = _get_exam_model(exam_id, db)
    _ensure_exam_access(exam, current_user)
    _ensure_exam_submittable(exam)

    questions = (
        db.query(MasterAnswerKey)
        .filter(MasterAnswerKey.exam_id == exam_id)
        .all()
    )
    if not questions:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Add at least one answer key question before submitting for approval",
        )

    total_marks = sum((Decimal(str(q.marks)) for q in questions), Decimal("0.00"))
    exam.status = "pending"
    exam.approved_by = None

    try:
        db.commit()
        return {
            "exam_id": exam.id,
            "status": exam.status,
            "question_count": len(questions),
            "total_marks": float(total_marks),
        }
    except SQLAlchemyError:
        db.rollback()
        raise HTTPException(
            status_code=500, detail="Failed to submit answer keys for approval"
        )
