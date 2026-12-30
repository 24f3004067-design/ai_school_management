from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.orm import Session

from app.core.security import require_roles
from app.database import get_db
from app.models.authmodel import User
from app.schemas.examschema import (
    ExamCreate,
    ExamIntelligenceResponse,
    ExamResponse,
    ExamUpdate,
)
from app.services.exam_intelligence_service import compute_exam_intelligence
from app.services.exam_service import (
    approve_exam,
    create_exam,
    delete_exam,
    get_exam,
    get_exams,
    reject_exam,
    submit_exam_for_approval,
    update_exam,
)

router = APIRouter(prefix="/exams", tags=["Exams"])


@router.post("", response_model=ExamResponse, status_code=status.HTTP_201_CREATED)
def create(
    exam: ExamCreate,
    current_user: User = Depends(require_roles("teacher", "admin")),
    db: Session = Depends(get_db),
):
    return create_exam(exam, current_user, db)


@router.get("", response_model=list[ExamResponse])
def list_all(
    current_user: User = Depends(require_roles("teacher", "admin")),
    db: Session = Depends(get_db),
):
    return get_exams(current_user, db)


@router.get("/{exam_id}", response_model=ExamResponse)
def get_one(
    exam_id: int,
    current_user: User = Depends(require_roles("teacher", "admin")),
    db: Session = Depends(get_db),
):
    return get_exam(exam_id, current_user, db)


@router.put("/{exam_id}", response_model=ExamResponse)
def update(
    exam_id: int,
    exam: ExamUpdate,
    current_user: User = Depends(require_roles("teacher", "admin")),
    db: Session = Depends(get_db),
):
    return update_exam(exam_id, exam, current_user, db)


@router.delete("/{exam_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete(
    exam_id: int,
    current_user: User = Depends(require_roles("teacher", "admin")),
    db: Session = Depends(get_db),
):
    delete_exam(exam_id, current_user, db)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/{exam_id}/submit", response_model=ExamResponse)
def submit(
    exam_id: int,
    current_user: User = Depends(require_roles("teacher", "admin")),
    db: Session = Depends(get_db),
):
    return submit_exam_for_approval(exam_id, current_user, db)


@router.post("/{exam_id}/approve", response_model=ExamResponse)
def approve(
    exam_id: int,
    current_user: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    return approve_exam(exam_id, current_user, db)


@router.post("/{exam_id}/reject", response_model=ExamResponse)
def reject(
    exam_id: int,
    current_user: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    return reject_exam(exam_id, current_user, db)


@router.get("/{exam_id}/intelligence", response_model=ExamIntelligenceResponse)
def intelligence(
    exam_id: int,
    current_user: User = Depends(require_roles("admin", "teacher")),
    db: Session = Depends(get_db),
):
    return compute_exam_intelligence(exam_id, current_user, db)
