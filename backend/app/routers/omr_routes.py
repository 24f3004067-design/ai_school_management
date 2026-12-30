from fastapi import APIRouter, Depends, File, Response, UploadFile, status
from sqlalchemy.orm import Session

from app.core.security import require_roles
from app.database import get_db
from app.models.authmodel import User
from app.schemas.omr_schema import (
    ExamResultRow,
    OMRBulkUploadResponse,
    OMREvaluationResponse,
    OMRIdentifyStudentResponse,
    OMRProcessResponse,
    OMRSubmissionResponse,
)
from app.services.omr_service import (
    bulk_upload_omr_sheets,
    delete_omr_submission,
    evaluate_omr_submission,
    get_exam_omr_submissions,
    get_exam_results,
    get_omr_submission,
    get_submission_evaluation,
    identify_student_from_omr,
    process_omr_submission,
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


@router.post(
    "/omr/submissions/{submission_id}/process",
    response_model=OMRProcessResponse,
)
def process_submission(
    submission_id: int,
    current_user: User = Depends(require_roles("admin", "teacher")),
    db: Session = Depends(get_db),
):
    return process_omr_submission(submission_id, current_user, db)


@router.post(
    "/omr/submissions/{submission_id}/identify-student",
    response_model=OMRIdentifyStudentResponse,
)
def identify_student(
    submission_id: int,
    current_user: User = Depends(require_roles("admin", "teacher")),
    db: Session = Depends(get_db),
):
    return identify_student_from_omr(submission_id, current_user, db)


@router.delete(
    "/omr/submissions/{submission_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(require_roles("admin"))],
)
def delete_submission(
    submission_id: int,
    db: Session = Depends(get_db),
):
    delete_omr_submission(submission_id, db)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post(
    "/omr/submissions/{submission_id}/evaluate",
    response_model=OMREvaluationResponse,
)
def evaluate_submission(
    submission_id: int,
    current_user: User = Depends(require_roles("admin", "teacher")),
    db: Session = Depends(get_db),
):
    return evaluate_omr_submission(submission_id, current_user, db)


@router.get(
    "/omr/submissions/{submission_id}/evaluation",
    response_model=OMREvaluationResponse,
)
def read_submission_evaluation(
    submission_id: int,
    current_user: User = Depends(require_roles("admin", "teacher")),
    db: Session = Depends(get_db),
):
    return get_submission_evaluation(submission_id, current_user, db)


@router.get(
    "/exams/{exam_id}/results",
    response_model=list[ExamResultRow],
)
def read_exam_results(
    exam_id: int,
    current_user: User = Depends(require_roles("admin", "teacher")),
    db: Session = Depends(get_db),
):
    return get_exam_results(exam_id, current_user, db)
