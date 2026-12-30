from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.orm import Session

from app.core.security import require_roles
from app.database import get_db
from app.models.authmodel import User
from app.schemas.answer_key_schema import (
    AnswerKeyBulkCreate,
    AnswerKeyCreate,
    AnswerKeyResponse,
    AnswerKeySubmitResponse,
    AnswerKeyUpdate,
)
from app.services.answer_key_service import (
    create_answer_key,
    create_answer_keys_bulk,
    delete_answer_key,
    get_answer_keys,
    submit_answer_keys_for_approval,
    update_answer_key,
)

router = APIRouter(tags=["Master Answer Keys"])


@router.post(
    "/exams/{exam_id}/answer-keys",
    response_model=AnswerKeyResponse,
    status_code=status.HTTP_201_CREATED,
)
def add_one(
    exam_id: int,
    payload: AnswerKeyCreate,
    current_user: User = Depends(require_roles("teacher", "admin")),
    db: Session = Depends(get_db),
):
    return create_answer_key(exam_id, payload, current_user, db)


@router.post(
    "/exams/{exam_id}/answer-keys/bulk",
    response_model=list[AnswerKeyResponse],
    status_code=status.HTTP_201_CREATED,
)
def add_bulk(
    exam_id: int,
    payload: AnswerKeyBulkCreate,
    current_user: User = Depends(require_roles("teacher", "admin")),
    db: Session = Depends(get_db),
):
    return create_answer_keys_bulk(exam_id, payload, current_user, db)


@router.get(
    "/exams/{exam_id}/answer-keys",
    response_model=list[AnswerKeyResponse],
)
def list_all(
    exam_id: int,
    current_user: User = Depends(require_roles("teacher", "admin")),
    db: Session = Depends(get_db),
):
    return get_answer_keys(exam_id, current_user, db)


@router.put(
    "/answer-keys/{answer_key_id}",
    response_model=AnswerKeyResponse,
)
def update_one(
    answer_key_id: int,
    payload: AnswerKeyUpdate,
    current_user: User = Depends(require_roles("teacher", "admin")),
    db: Session = Depends(get_db),
):
    return update_answer_key(answer_key_id, payload, current_user, db)


@router.delete(
    "/answer-keys/{answer_key_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def delete_one(
    answer_key_id: int,
    current_user: User = Depends(require_roles("teacher", "admin")),
    db: Session = Depends(get_db),
):
    delete_answer_key(answer_key_id, current_user, db)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post(
    "/exams/{exam_id}/answer-keys/submit",
    response_model=AnswerKeySubmitResponse,
)
def submit(
    exam_id: int,
    current_user: User = Depends(require_roles("teacher", "admin")),
    db: Session = Depends(get_db),
):
    return submit_answer_keys_for_approval(exam_id, current_user, db)
