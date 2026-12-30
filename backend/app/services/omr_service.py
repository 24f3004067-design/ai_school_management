
from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path
from uuid import uuid4

from fastapi import HTTPException, UploadFile, status
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session, joinedload

from app.models.authmodel import User
from app.models.exam_result import ExamResult
from app.models.master_answer_key import MasterAnswerKey
from app.models.omr_submission import OMRSubmission
from app.models.student import Student
from app.models.student_answer import StudentAnswer
from app.services.exam_service import _ensure_exam_access, _get_exam_model
from app.services.omr_answer_detector import (
    OMRAnswerDetectionError,
    detect_answers_from_processed_image,
)
from app.services.omr_evaluator import (
    _parse_correct_options,
    evaluate_answers_against_keys,
)
from app.services.omr_preprocessor import OMRPreprocessError, preprocess_omr_image
from app.services.omr_roll_detector import (
    OMRRollDetectionError,
    detect_roll_number_from_processed_image,
)


UPLOAD_DIR = Path("uploads/omr")
PROCESSED_DIR = Path("uploads/omr/processed")
ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png"}
MAX_FILE_SIZE = 10 * 1024 * 1024


async def bulk_upload_omr_sheets(
    exam_id: int,
    files: list[UploadFile],
    current_user: User,
    db: Session,
):
    exam = _get_exam_model(exam_id, db)
    _ensure_exam_access(exam, current_user)

    if exam.status != "approved":
        raise HTTPException(400, "Exam is not approved.")

    if not files:
        raise HTTPException(400, "Upload at least one image.")

    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

    saved_paths = []
    submissions = []

    try:
        for file in files:
            filename = Path(file.filename or "").name
            ext = Path(filename).suffix.lower()

            if ext not in ALLOWED_EXTENSIONS:
                raise HTTPException(400, f"Invalid file: {filename}")

            content = await file.read()

            if not content:
                raise HTTPException(400, f"{filename} is empty.")

            if len(content) > MAX_FILE_SIZE:
                raise HTTPException(400, f"{filename} exceeds 10 MB.")

            # Verify actual JPG/PNG file signature
            valid_jpg = content.startswith(b"\xff\xd8\xff")
            valid_png = content.startswith(b"\x89PNG\r\n\x1a\n")

            if not ((ext in {".jpg", ".jpeg"} and valid_jpg) or
                    (ext == ".png" and valid_png)):
                raise HTTPException(400, f"Invalid image: {filename}")

            unique_name = f"{uuid4().hex}{ext}"
            path = UPLOAD_DIR / unique_name
            path.write_bytes(content)
            saved_paths.append(path)

            submission = OMRSubmission(
                exam_id=exam_id,
                student_id=None,
                uploaded_by=current_user.id,
                image_path=str(path),
                status="uploaded",
            )

            db.add(submission)
            submissions.append(submission)

        db.commit()

        for submission in submissions:
            db.refresh(submission)

        return {
            "message": "OMR images uploaded successfully",
            "uploaded_count": len(submissions),
            "submissions": [
                {
                    "id": s.id,
                    "filename": p.name,
                    "status": s.status,
                }
                for s, p in zip(submissions, saved_paths)
            ],
        }

    except HTTPException:
        db.rollback()
        for path in saved_paths:
            path.unlink(missing_ok=True)
        raise

    except (SQLAlchemyError, OSError):
        db.rollback()
        for path in saved_paths:
            path.unlink(missing_ok=True)

        raise HTTPException(
            status_code=500,
            detail="Failed to upload OMR images.",
        )

    finally:
        for file in files:
            await file.close()


def get_exam_omr_submissions(
    exam_id: int,
    current_user: User,
    db: Session,
):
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
        raise HTTPException(500, "Failed to fetch submissions.")


def get_omr_submission(
    submission_id: int,
    current_user: User,
    db: Session,
):
    try:
        submission = db.query(OMRSubmission).filter(
            OMRSubmission.id == submission_id
        ).first()
    except SQLAlchemyError:
        raise HTTPException(500, "Failed to fetch submission.")

    if not submission:
        raise HTTPException(404, "OMR submission not found.")

    exam = _get_exam_model(submission.exam_id, db)
    _ensure_exam_access(exam, current_user)

    return submission


def process_omr_submission(
    submission_id: int,
    current_user: User,
    db: Session,
) -> dict:
    submission = get_omr_submission(submission_id, current_user, db)

    # Mark submission as processing before running OpenCV work
    try:
        submission.status = "processing"
        db.commit()
        db.refresh(submission)
    except SQLAlchemyError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to update submission status to processing.",
        )

    input_path = Path(submission.image_path)
    output_path = PROCESSED_DIR / f"submission_{submission.id}_processed.png"

    if not input_path.is_file():
        try:
            submission.status = "failed"
            db.commit()
        except SQLAlchemyError:
            db.rollback()
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Uploaded OMR image file not found on the server.",
        )

    try:
        result = preprocess_omr_image(input_path, output_path)
    except OMRPreprocessError as exc:
        try:
            submission.status = "failed"
            db.commit()
        except SQLAlchemyError:
            db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc
    except Exception as exc:
        try:
            submission.status = "failed"
            db.commit()
        except SQLAlchemyError:
            db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unexpected error while preprocessing OMR image.",
        ) from exc

    try:
        submission.status = "processed"
        db.commit()
        db.refresh(submission)
    except SQLAlchemyError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Image preprocessed, but failed to update submission status.",
        )

    return {
        "submission_id": submission.id,
        "exam_id": submission.exam_id,
        "status": submission.status,
        "original_image_path": submission.image_path,
        "processed_image_path": result.processed_image_path,
        "boundary_detected": result.boundary_detected,
        "alignment_method": result.alignment_method,
        "rotation_angle": result.rotation_angle,
        "image_width": result.image_width,
        "image_height": result.image_height,
        "message": "OMR image preprocessed successfully.",
    }


def _find_student_by_roll(db: Session, exam_class_name: str, roll_number: str) -> Student | None:
    """Match detected roll number against students in the exam's class/section."""
    base_query = db.query(Student).options(joinedload(Student.user))

    # Support exam.class_name formatted as "Grade 10 - A" -> class_name="Grade 10", section="A"
    if " - " in exam_class_name:
        cls_part, sec_part = [p.strip() for p in exam_class_name.rsplit(" - ", 1)]
        student = (
            base_query.filter(
                Student.class_name == cls_part,
                Student.section == sec_part,
                Student.roll_number == roll_number,
            ).first()
        )
        if student:
            return student
    else:
        student = (
            base_query.filter(
                Student.class_name == exam_class_name.strip(),
                Student.roll_number == roll_number,
            ).first()
        )
        if student:
            return student

    # Fallback: exact 4-digit roll match only if unambiguous (e.g. unique across database)
    matches = base_query.filter(Student.roll_number == roll_number).all()
    if len(matches) == 1:
        return matches[0]
    return None


def identify_student_from_omr(
    submission_id: int,
    current_user: User,
    db: Session,
) -> dict:
    submission = get_omr_submission(submission_id, current_user, db)
    exam = _get_exam_model(submission.exam_id, db)

    processed_path = PROCESSED_DIR / f"submission_{submission.id}_processed.png"
    if not processed_path.is_file():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Processed image not found. Run POST /omr/submissions/{submission_id}/process first.",
        )

    try:
        detection = detect_roll_number_from_processed_image(processed_path)
    except OMRRollDetectionError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    issues = list(detection.issues)
    student: Student | None = None

    if detection.detected_roll_number:
        student = _find_student_by_roll(db, exam.class_name, detection.detected_roll_number)
        if not student:
            issues.append(
                f"Detected roll number '{detection.detected_roll_number}' does not match any student in '{exam.class_name}'."
            )

    try:
        if student:
            submission.student_id = student.id
            submission.status = "identified"
            message = f"Student identified: {student.user.username if student.user else student.id} (Roll {student.roll_number})."
        else:
            submission.student_id = None
            submission.status = "needs_review"
            message = (
                issues[0]
                if issues
                else "Could not identify student from the processed OMR image."
            )
        db.commit()
        db.refresh(submission)
    except SQLAlchemyError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to save identified student to the submission.",
        )

    student_info = None
    if student:
        student_info = {
            "id": student.id,
            "user_id": student.user_id,
            "username": student.user.username if student.user else "",
            "email": student.user.email if student.user else "",
            "roll_number": student.roll_number,
            "class_name": student.class_name,
            "section": student.section,
        }

    return {
        "submission_id": submission.id,
        "exam_id": submission.exam_id,
        "status": submission.status,
        "processed_image_path": processed_path.as_posix(),
        "bubbles_detected": detection.bubbles_detected,
        "digit_columns": detection.digit_columns,
        "detected_roll_number": detection.detected_roll_number,
        "student_identified": student is not None,
        "student": student_info,
        "column_details": detection.column_details,
        "issues": issues,
        "message": message,
    }


def delete_omr_submission(submission_id: int, db: Session) -> None:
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

    original_path = Path(submission.image_path)
    processed_path = PROCESSED_DIR / f"submission_{submission.id}_processed.png"

    try:
        db.delete(submission)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot delete OMR submission with linked student answers.",
        )
    except SQLAlchemyError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to delete OMR submission.",
        )

    # Remove stored original and processed files only after DB delete succeeds
    original_path.unlink(missing_ok=True)
    processed_path.unlink(missing_ok=True)


def _student_to_dict(student: Student | None) -> dict | None:
    if not student:
        return None
    return {
        "id": student.id,
        "user_id": student.user_id,
        "username": student.user.username if student.user else "",
        "email": student.user.email if student.user else "",
        "roll_number": student.roll_number,
        "class_name": student.class_name,
        "section": student.section,
    }


def evaluate_omr_submission(
    submission_id: int,
    current_user: User,
    db: Session,
) -> dict:
    submission = get_omr_submission(submission_id, current_user, db)

    processed_path = PROCESSED_DIR / f"submission_{submission.id}_processed.png"
    if not processed_path.is_file():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Processed image not found. Run POST /omr/submissions/{submission_id}/process first.",
        )

    answer_keys = (
        db.query(MasterAnswerKey)
        .filter(MasterAnswerKey.exam_id == submission.exam_id)
        .order_by(MasterAnswerKey.question_number)
        .all()
    )
    if not answer_keys:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No master answer key found for this exam. Add answer key questions first.",
        )

    try:
        detected = detect_answers_from_processed_image(processed_path)
    except OMRAnswerDetectionError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)
        ) from exc

    evaluation = evaluate_answers_against_keys(detected.answers, answer_keys)
    issues = list(detected.issues)

    student = None
    if submission.student_id is not None:
        student = (
            db.query(Student)
            .options(joinedload(Student.user))
            .filter(Student.id == submission.student_id)
            .first()
        )

    exam_result_saved = False
    try:
        existing_rows = {
            row.answer_key_id: row
            for row in db.query(StudentAnswer)
            .filter(StudentAnswer.submission_id == submission.id)
            .all()
        }
        for item in evaluation.items:
            row = existing_rows.get(item.answer_key_id)
            if row:
                row.selected_answer = item.selected_answer
                row.marks_obtained = item.marks_obtained
            else:
                db.add(
                    StudentAnswer(
                        submission_id=submission.id,
                        answer_key_id=item.answer_key_id,
                        selected_answer=item.selected_answer,
                        marks_obtained=item.marks_obtained,
                    )
                )

        if student is not None:
            result_row = (
                db.query(ExamResult)
                .filter(
                    ExamResult.exam_id == submission.exam_id,
                    ExamResult.student_id == student.id,
                )
                .first()
            )
            if result_row:
                result_row.total_marks = evaluation.total_marks
                result_row.percentage = evaluation.percentage
                result_row.status = "evaluated"
            else:
                db.add(
                    ExamResult(
                        exam_id=submission.exam_id,
                        student_id=student.id,
                        total_marks=evaluation.total_marks,
                        percentage=evaluation.percentage,
                        status="evaluated",
                    )
                )
            submission.status = "evaluated"
            exam_result_saved = True
        else:
            submission.status = "needs_review"
            issues.append(
                "Student not linked yet — identify the student to save final ExamResult."
            )

        db.commit()
        db.refresh(submission)
    except SQLAlchemyError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to save evaluation results.",
        )

    message = (
        f"Evaluated: {evaluation.correct_count} correct, {evaluation.incorrect_count} incorrect, "
        f"{evaluation.unanswered_count} unanswered ({evaluation.total_marks}/{evaluation.max_marks} marks, {evaluation.percentage}%)."
    )

    return {
        "submission_id": submission.id,
        "exam_id": submission.exam_id,
        "student_id": submission.student_id,
        "student": _student_to_dict(student),
        "status": submission.status,
        "exam_result_saved": exam_result_saved,
        "total_questions": evaluation.total_questions,
        "correct_count": evaluation.correct_count,
        "incorrect_count": evaluation.incorrect_count,
        "unanswered_count": evaluation.unanswered_count,
        "total_marks": float(evaluation.total_marks),
        "max_marks": float(evaluation.max_marks),
        "percentage": float(evaluation.percentage),
        "issues": issues,
        "answers": [
            {
                "answer_key_id": item.answer_key_id,
                "question_number": item.question_number,
                "selected_answer": item.selected_answer,
                "correct_answer": item.correct_answer,
                "is_correct": item.is_correct,
                "result_symbol": item.result_symbol,
                "marks_obtained": float(item.marks_obtained),
                "max_marks": float(item.max_marks),
                "chapter": item.chapter,
                "concept": item.concept,
            }
            for item in evaluation.items
        ],
        "message": message,
    }


def get_submission_evaluation(
    submission_id: int,
    current_user: User,
    db: Session,
) -> dict:
    submission = get_omr_submission(submission_id, current_user, db)

    saved_rows = (
        db.query(StudentAnswer, MasterAnswerKey)
        .join(MasterAnswerKey, MasterAnswerKey.id == StudentAnswer.answer_key_id)
        .filter(StudentAnswer.submission_id == submission.id)
        .order_by(MasterAnswerKey.question_number)
        .all()
    )
    if not saved_rows:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No evaluation found for this submission yet. Click Evaluate first.",
        )

    student = None
    if submission.student_id is not None:
        student = (
            db.query(Student)
            .options(joinedload(Student.user))
            .filter(Student.id == submission.student_id)
            .first()
        )

    correct_count = 0
    incorrect_count = 0
    unanswered_count = 0
    total_marks = Decimal("0.00")
    max_marks = Decimal("0.00")
    answers_out: list[dict] = []

    for sa, key in saved_rows:
        key_max = Decimal(str(key.marks)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        awarded = Decimal(str(sa.marks_obtained or 0)).quantize(
            Decimal("0.01"), rounding=ROUND_HALF_UP
        )
        max_marks += key_max
        total_marks += awarded

        if not sa.selected_answer:
            is_correct: bool | None = None
            symbol = "—"
            unanswered_count += 1
        elif _parse_correct_options(sa.selected_answer) == _parse_correct_options(key.correct_answer):
            is_correct = True
            symbol = "✓"
            correct_count += 1
        else:
            is_correct = False
            symbol = "✕"
            incorrect_count += 1

        answers_out.append(
            {
                "answer_key_id": key.id,
                "question_number": key.question_number,
                "selected_answer": sa.selected_answer,
                "correct_answer": key.correct_answer.strip().upper(),
                "is_correct": is_correct,
                "result_symbol": symbol,
                "marks_obtained": float(awarded),
                "max_marks": float(key_max),
                "chapter": key.chapter,
                "concept": key.concept,
            }
        )

    percentage = (
        ((total_marks / max_marks) * Decimal("100")).quantize(
            Decimal("0.01"), rounding=ROUND_HALF_UP
        )
        if max_marks > 0
        else Decimal("0.00")
    )

    exam_result_saved = False
    if student is not None:
        exam_result_saved = (
            db.query(ExamResult.id)
            .filter(
                ExamResult.exam_id == submission.exam_id,
                ExamResult.student_id == student.id,
            )
            .first()
            is not None
        )

    return {
        "submission_id": submission.id,
        "exam_id": submission.exam_id,
        "student_id": submission.student_id,
        "student": _student_to_dict(student),
        "status": submission.status,
        "exam_result_saved": exam_result_saved,
        "total_questions": len(answers_out),
        "correct_count": correct_count,
        "incorrect_count": incorrect_count,
        "unanswered_count": unanswered_count,
        "total_marks": float(total_marks),
        "max_marks": float(max_marks),
        "percentage": float(percentage),
        "issues": [],
        "answers": answers_out,
        "message": f"Score: {total_marks}/{max_marks} ({percentage}%)",
    }


def get_exam_results(
    exam_id: int,
    current_user: User,
    db: Session,
) -> list[dict]:
    exam = _get_exam_model(exam_id, db)
    _ensure_exam_access(exam, current_user)
    try:
        rows = (
            db.query(ExamResult, Student)
            .join(Student, Student.id == ExamResult.student_id)
            .options(joinedload(Student.user))
            .filter(ExamResult.exam_id == exam_id)
            .order_by(ExamResult.total_marks.desc(), Student.roll_number)
            .all()
        )
        return [
            {
                "id": res.id,
                "exam_id": res.exam_id,
                "student_id": stu.id,
                "roll_number": stu.roll_number,
                "username": stu.user.username if stu.user else "",
                "email": stu.user.email if stu.user else "",
                "class_name": stu.class_name,
                "section": stu.section,
                "total_marks": float(res.total_marks or 0),
                "percentage": float(res.percentage or 0),
                "status": res.status,
                "updated_at": res.updated_at,
            }
            for res, stu in rows
        ]
    except SQLAlchemyError:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to fetch exam results.",
        )
