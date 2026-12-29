from fastapi import HTTPException, status
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session

from app.models.authmodel import User
from app.models.exam import Exam


def _ensure_exam_access(exam: Exam, current_user: User) -> None:
    if current_user.role == "admin":
        return
    if current_user.role == "teacher" and exam.created_by == current_user.id:
        return
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Insufficient permissions for this exam",
    )


def _get_exam_model(exam_id: int, db: Session) -> Exam:
    exam = db.query(Exam).filter(Exam.id == exam_id).first()
    if not exam:
        raise HTTPException(status_code=404, detail="Exam not found")
    return exam


# Create exam (always starts in 'draft')
def create_exam(exam_data, current_user: User, db: Session) -> Exam:
    exam = Exam(
        title=exam_data.title.strip(),
        subject=exam_data.subject.strip(),
        class_name=exam_data.class_name.strip(),
        created_by=current_user.id,
        approved_by=None,
        status="draft",
    )
    db.add(exam)
    try:
        db.commit()
        db.refresh(exam)
        return exam
    except SQLAlchemyError:
        db.rollback()
        raise HTTPException(status_code=500, detail="Failed to create exam")


# Get all exams (admin sees all, teacher sees exams they created)
def get_exams(current_user: User, db: Session) -> list[Exam]:
    try:
        query = db.query(Exam)
        if current_user.role != "admin":
            query = query.filter(Exam.created_by == current_user.id)
        return query.order_by(Exam.id).all()
    except SQLAlchemyError:
        raise HTTPException(status_code=500, detail="Failed to fetch exams")


# Get one exam
def get_exam(exam_id: int, current_user: User, db: Session) -> Exam:
    try:
        exam = _get_exam_model(exam_id, db)
    except HTTPException:
        raise
    except SQLAlchemyError:
        raise HTTPException(status_code=500, detail="Failed to fetch exam")
    _ensure_exam_access(exam, current_user)
    return exam


# Update exam (allowed only in 'draft' or 'rejected' status)
def update_exam(exam_id: int, exam_data, current_user: User, db: Session) -> Exam:
    exam = _get_exam_model(exam_id, db)
    _ensure_exam_access(exam, current_user)

    if exam.status not in ("draft", "rejected"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot update exam while status is '{exam.status}'",
        )

    updates = exam_data.model_dump(exclude_unset=True)
    if "title" in updates and updates["title"] is not None:
        exam.title = updates["title"].strip()
    if "subject" in updates and updates["subject"] is not None:
        exam.subject = updates["subject"].strip()
    if "class_name" in updates and updates["class_name"] is not None:
        exam.class_name = updates["class_name"].strip()

    try:
        db.commit()
        db.refresh(exam)
        return exam
    except SQLAlchemyError:
        db.rollback()
        raise HTTPException(status_code=500, detail="Failed to update exam")


# Delete exam
def delete_exam(exam_id: int, current_user: User, db: Session) -> None:
    exam = _get_exam_model(exam_id, db)
    _ensure_exam_access(exam, current_user)

    if current_user.role != "admin" and exam.status not in ("draft", "rejected"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Teachers can only delete draft or rejected exams (current status: '{exam.status}')",
        )

    try:
        db.delete(exam)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot delete exam with linked answer keys, submissions, or results",
        )
    except SQLAlchemyError:
        db.rollback()
        raise HTTPException(status_code=500, detail="Failed to delete exam")


# Submit exam for admin approval ('draft' or 'rejected' -> 'pending')
def submit_exam_for_approval(exam_id: int, current_user: User, db: Session) -> Exam:
    exam = _get_exam_model(exam_id, db)
    _ensure_exam_access(exam, current_user)

    if exam.status not in ("draft", "rejected"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Only draft or rejected exams can be submitted (current status: '{exam.status}')",
        )

    exam.status = "pending"
    exam.approved_by = None
    try:
        db.commit()
        db.refresh(exam)
        return exam
    except SQLAlchemyError:
        db.rollback()
        raise HTTPException(
            status_code=500, detail="Failed to submit exam for approval"
        )


# Admin approves a pending exam ('pending' -> 'approved')
def approve_exam(exam_id: int, current_user: User, db: Session) -> Exam:
    exam = _get_exam_model(exam_id, db)

    if exam.status != "pending":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Only pending exams can be approved (current status: '{exam.status}')",
        )

    exam.status = "approved"
    exam.approved_by = current_user.id
    try:
        db.commit()
        db.refresh(exam)
        return exam
    except SQLAlchemyError:
        db.rollback()
        raise HTTPException(status_code=500, detail="Failed to approve exam")


# Admin rejects a pending exam ('pending' -> 'rejected')
def reject_exam(exam_id: int, current_user: User, db: Session) -> Exam:
    exam = _get_exam_model(exam_id, db)

    if exam.status != "pending":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Only pending exams can be rejected (current status: '{exam.status}')",
        )

    exam.status = "rejected"
    exam.approved_by = current_user.id
    try:
        db.commit()
        db.refresh(exam)
        return exam
    except SQLAlchemyError:
        db.rollback()
        raise HTTPException(status_code=500, detail="Failed to reject exam")
