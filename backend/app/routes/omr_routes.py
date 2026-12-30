from fastapi import APIRouter, Depends, File, UploadFile, status
from sqlalchemy.orm import Session

from app.core.security import require_roles
from app.database import get_db
from app.models.authmodel import User
from app.schemas.omr_schema import OMRBulkUploadResponse, OMRSubmissionResponse
from app.services.omr_service import (
    bulk_upload_omr_sheets,
    get_exam_omr_submissions,
    get_omr_submission,
)

router = APIRouter(tags=["OMR Upload"])


@router.post(
    "/exams/{exam_id}/omr/bulk-upload",
    response_model=OMRBulkUploadResponse,
    status_code=status.HTTP_201_CREATED,
)
async def bulk_upload(
    exam_id: int,
    files: list[UploadFile] = File(
        ..., description="One or more OMR sheet images (JPG, JPEG, or PNG)"
    ),
    current_user: User = Depends(require_roles("admin", "teacher")),
    db: Session = Depends(get_db),
):
    return await bulk_upload_omr_sheets(exam_id, files, current_user, db)


@router.get(
    "/exams/{exam_id}/omr/submissions",
    response_model=list[OMRSubmissionResponse],
)
def list_exam_submissions(
    exam_id: int,
    current_user: User = Depends(require_roles("admin", "teacher")),
    db: Session = Depends(get_db),
):
    return get_exam_omr_submissions(exam_id, current_user, db)


@router.get(
    "/omr/submissions/{submission_id}",
    response_model=OMRSubmissionResponse,
)
def get_single_submission(
    submission_id: int,
    current_user: User = Depends(require_roles("admin", "teacher")),
    db: Session = Depends(get_db),
):
    return get_omr_submission(submission_id, current_user, db)
