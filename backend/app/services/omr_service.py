from pathlib import Path
from uuid import uuid4

from fastapi import HTTPException, UploadFile, status
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.models.authmodel import User
from app.models.omr_submission import OMRSubmission
from app.services.exam_service import _ensure_exam_access, _get_exam_model

UPLOAD_DIR = Path("uploads") / "omr"
ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png"}
ALLOWED_CONTENT_TYPES = {"image/jpeg", "image/jpg", "image/png"}
MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024  # 10 MB per image


def _is_valid_image_header(raw_bytes: bytes, ext: str) -> bool:
    if ext in {".jpg", ".jpeg"}:
        return raw_bytes.startswith(b"\xff\xd8\xff")
    if ext == ".png":
        return raw_bytes.startswith(b"\x89PNG\r\n\x1a\n")
    return False


async def bulk_upload_omr_sheets(
    exam_id: int,
    files: list[UploadFile],
    current_user: User,
    db: Session,
) -> dict:
    exam = _get_exam_model(exam_id, db)
    _ensure_exam_access(exam, current_user)

    if exam.status != "approved":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Exam must be approved before uploading OMR sheets (current status: '{exam.status}')",
        )

    if not files:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please upload at least one JPG, JPEG, or PNG image.",
        )

    # Validate every uploaded file before saving anything to disk or the database
    validated: list[tuple[str, str, bytes]] = []
    for upload in files:
        try:
            original_name = Path(upload.filename or "omr_image").name
            ext = Path(original_name).suffix.lower()

            if ext not in ALLOWED_EXTENSIONS:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Invalid file '{original_name}'. Only JPG, JPEG, and PNG files are allowed.",
                )

            if upload.content_type and upload.content_type.lower() not in ALLOWED_CONTENT_TYPES:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Invalid content type '{upload.content_type}' for '{original_name}'.",
                )

            raw_bytes = await upload.read()
        finally:
            await upload.close()

        if not raw_bytes:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"File '{original_name}' is empty.",
            )
        if len(raw_bytes) > MAX_FILE_SIZE_BYTES:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"File '{original_name}' exceeds the 10 MB size limit.",
            )
        if not _is_valid_image_header(raw_bytes, ext):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"File '{original_name}' is not a valid JPG or PNG image.",
            )

        validated.append((original_name, ext, raw_bytes))

    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    saved_paths: list[Path] = []
    submissions: list[OMRSubmission] = []
    filenames: list[str] = []

    try:
        for original_name, ext, raw_bytes in validated:
            unique_name = f"exam_{exam_id}_{uuid4().hex}{ext}"
            disk_path = UPLOAD_DIR / unique_name
            disk_path.write_bytes(raw_bytes)
            saved_paths.append(disk_path)

            image_path = f"uploads/omr/{unique_name}"
            record = OMRSubmission(
                exam_id=exam_id,
                student_id=None,
                uploaded_by=current_user.id,
                image_path=image_path,
                status="uploaded",
            )
            db.add(record)
            submissions.append(record)
            filenames.append(original_name)

        db.commit()
        for record in submissions:
            db.refresh(record)
    except SQLAlchemyError:
        db.rollback()
        for disk_path in saved_paths:
            disk_path.unlink(missing_ok=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to save OMR submissions to the database.",
        )
    except OSError:
        db.rollback()
        for disk_path in saved_paths:
            disk_path.unlink(missing_ok=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to save uploaded image files on the server.",
        )

    return {
        "exam_id": exam_id,
        "uploaded_count": len(submissions),
        "submissions": [
            {
                "id": record.id,
                "exam_id": record.exam_id,
                "uploaded_by": record.uploaded_by,
                "filename": orig_name,
                "image_path": record.image_path,
                "status": record.status,
            }
            for record, orig_name in zip(submissions, filenames)
        ],
    }


def get_exam_omr_submissions(
    exam_id: int,
    current_user: User,
    db: Session,
) -> list[OMRSubmission]:
    exam = _get_exam_model(exam_id, db)
    _ensure_exam_access(exam, current_user)
    try:
        return (
            db.query(OMRSubmission)
            .filter(OMRSubmission.exam_id == exam_id)
            .order_by(OMRSubmission.id.desc())
            .all()
        )
    except SQLAlchemyError:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to fetch OMR submissions.",
        )


def get_omr_submission(
    submission_id: int,
    current_user: User,
    db: Session,
) -> OMRSubmission:
    try:
        submission = (
            db.query(OMRSubmission)
            .filter(OMRSubmission.id == submission_id)
            .first()
        )
    except SQLAlchemyError:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to fetch OMR submission.",
        )
    if not submission:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="OMR submission not found.",
        )

    exam = _get_exam_model(submission.exam_id, db)
    _ensure_exam_access(exam, current_user)
    return submission
