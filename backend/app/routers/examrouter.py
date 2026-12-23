from datetime import datetime, timezone
from decimal import Decimal
import re

from fastapi import APIRouter, Depends, File, HTTPException, Response, UploadFile, status
from fastapi.concurrency import run_in_threadpool
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.deps import ensure_class_subject_access, is_admin, require_teacher_or_admin
from app.database import get_db
from app.models.academics import SchoolClass, StudentProfile, Subject, TeacherAssignment
from app.models.auth.authmodel import User
from app.models.exam_omr import (
    EvaluationHistory,
    Exam,
    ExamQuestion,
    MasterAnswerKey,
    OMRBatch,
    OMRSubmission,
    SubmissionAnswer,
)
from app.schemas.examschema import (
    BatchUploadItemOutcome,
    EvaluationHistoryItemOut,
    ExamCreate,
    ExamMasterKeyStateOut,
    ExamOut,
    ExamResultsOut,
    MasterAnswerKeyOut,
    MasterKeyConfirmRequest,
    StudentBatchUploadResponse,
    StudentSubmissionOut,
    SubmissionAnswerOut,
)
from app.services.omr.evaluator import evaluate_against_master_key, result_symbol
from app.services.omr.master_extractor import (
    MasterExtractionError,
    extract_master_answer_sheet,
    normalize_subject_code,
)
from app.services.omr.student_extractor import extract_student_sheets_from_file

MAX_STUDENT_FILES_PER_BATCH = 50
VALID_OPTION_RE = re.compile(r"^[A-F]$")

router = APIRouter(prefix="/exams", tags=["Exams & Master OMR"])


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _get_exam_or_404(db: Session, exam_id: int) -> Exam:
    exam = db.query(Exam).filter(Exam.id == exam_id).first()
    if not exam:
        raise HTTPException(status_code=404, detail="Exam not found.")
    return exam


def _get_active_master_key(db: Session, exam_id: int) -> MasterAnswerKey | None:
    return (
        db.query(MasterAnswerKey)
        .filter(
            MasterAnswerKey.exam_id == exam_id,
            MasterAnswerKey.is_active.is_(True),
            MasterAnswerKey.status == "verified",
        )
        .first()
    )


def _exam_to_out(db: Session, exam: Exam) -> ExamOut:
    active_key = _get_active_master_key(db, exam.id)
    sub_count = (
        db.query(func.count(OMRSubmission.id)).filter(OMRSubmission.exam_id == exam.id).scalar() or 0
    )
    sc = exam.school_class
    subj = exam.subject
    return ExamOut(
        id=exam.id,
        class_id=exam.class_id,
        class_label=f"{sc.name} - {sc.section} ({sc.academic_year})",
        subject_id=exam.subject_id,
        subject_name=subj.name,
        subject_code=subj.code,
        name=exam.name,
        total_questions=exam.total_questions,
        marks_per_correct=float(exam.marks_per_correct),
        negative_marks=float(exam.negative_marks),
        max_marks=float(exam.max_marks),
        status=exam.status,
        has_verified_master_key=active_key is not None,
        active_master_key_version=active_key.version if active_key else None,
        submission_count=int(sub_count),
        created_at=exam.created_at,
    )


def _master_key_to_out(
    key: MasterAnswerKey,
    expected_subject_code: str,
    active_key: MasterAnswerKey | None,
) -> MasterAnswerKeyOut:
    expected_norm = normalize_subject_code(expected_subject_code)
    detected_norm = normalize_subject_code(key.detected_subject_code)
    matches = bool(detected_norm) and detected_norm == expected_norm
    blank = list(key.blank_questions or [])
    multi = list(key.multiple_marked_questions or [])
    unc = list(key.uncertain_questions or [])
    can_auto = matches and not blank and not multi and not unc and len(key.detected_answers or {}) > 0
    return MasterAnswerKeyOut(
        id=key.id,
        exam_id=key.exam_id,
        version=key.version,
        status=key.status,  # type: ignore[arg-type]
        is_active=bool(key.is_active),
        filename=key.filename,
        extraction_mode=key.extraction_mode,
        expected_subject_code=expected_norm,
        detected_subject_code=detected_norm or None,
        subject_code_matches=matches,
        master_marker_roll=key.master_marker_roll,
        rotation_applied=key.rotation_applied,
        detected_answers=key.detected_answers or {},
        verified_answers=key.verified_answers,
        blank_questions=blank,
        multiple_marked_questions=multi,
        uncertain_questions=unc,
        issues=list(key.issues or []),
        can_auto_confirm=can_auto,
        has_existing_active_key=active_key is not None and active_key.id != key.id,
        existing_active_version=active_key.version if (active_key and active_key.id != key.id) else None,
        update_reason=key.update_reason,
        verified_at=key.verified_at,
        created_at=key.created_at,
        image_url=f"/exams/{key.exam_id}/master-key/{key.id}/image",
    )


def _submission_to_out(sub: OMRSubmission) -> StudentSubmissionOut:
    sorted_answers = sorted(sub.answers, key=lambda a: a.question_number)
    answer_rows = [
        SubmissionAnswerOut(
            question_number=a.question_number,
            student_answer=a.corrected_option or a.detected_option,
            marked_options=list(a.marked_options or []),
            detected_status=a.detected_status,
            correct_answer=a.correct_option,
            is_correct=a.is_correct,
            result_symbol=result_symbol(a.is_correct),
            marks_awarded=float(a.marks_awarded),
        )
        for a in sorted_answers
    ]
    return StudentSubmissionOut(
        id=sub.id,
        exam_id=sub.exam_id,
        batch_id=sub.batch_id,
        student_profile_id=sub.student_profile_id,
        filename=sub.filename,
        page_number=sub.page_number,
        roll_number=sub.corrected_roll_number or sub.detected_roll_number,
        subject_code=sub.corrected_subject_code or sub.detected_subject_code,
        status=sub.status,
        evaluation_stopped=sub.status == "rejected",
        rotation_applied=sub.rotation_applied,
        issues=list(sub.issues or []),
        total_questions=sub.total_questions,
        correct_count=sub.correct_count,
        incorrect_count=sub.incorrect_count,
        unanswered_count=sub.unanswered_count,
        marks_obtained=float(sub.marks_obtained),
        max_marks=float(sub.max_marks),
        percentage=float(sub.percentage),
        answers=answer_rows,
        image_url=f"/exams/{sub.exam_id}/submissions/{sub.id}/image" if sub.original_image else None,
        created_at=sub.created_at,
    )


def _build_evaluation_snapshot(submissions: list[OMRSubmission]) -> list[dict]:
    snapshot: list[dict] = []
    for sub in submissions:
        snapshot.append(
            {
                "submission_id": sub.id,
                "student_profile_id": sub.student_profile_id,
                "roll_number": sub.corrected_roll_number or sub.detected_roll_number,
                "subject_code": sub.corrected_subject_code or sub.detected_subject_code,
                "status": sub.status,
                "correct_count": sub.correct_count,
                "incorrect_count": sub.incorrect_count,
                "unanswered_count": sub.unanswered_count,
                "marks_obtained": float(sub.marks_obtained),
                "max_marks": float(sub.max_marks),
                "percentage": float(sub.percentage),
                "answers": [
                    {
                        "question_number": a.question_number,
                        "student_answer": a.corrected_option or a.detected_option,
                        "marked_options": list(a.marked_options or []),
                        "detected_status": a.detected_status,
                        "correct_answer": a.correct_option,
                        "is_correct": a.is_correct,
                        "marks_awarded": float(a.marks_awarded),
                    }
                    for a in sorted(sub.answers, key=lambda x: x.question_number)
                ],
            }
        )
    return snapshot


# --- Exam CRUD ---

@router.get("", response_model=list[ExamOut])
def list_exams(user: User = Depends(require_teacher_or_admin), db: Session = Depends(get_db)):
    query = db.query(Exam)
    if not is_admin(user):
        pairs = (
            db.query(TeacherAssignment.class_id, TeacherAssignment.subject_id)
            .filter(TeacherAssignment.teacher_id == user.id)
            .all()
        )
        if not pairs:
            return []
        pair_set = {(c_id, s_id) for c_id, s_id in pairs}
        exams = query.order_by(Exam.created_at.desc()).all()
        exams = [e for e in exams if (e.class_id, e.subject_id) in pair_set]
    else:
        exams = query.order_by(Exam.created_at.desc()).all()
    return [_exam_to_out(db, e) for e in exams]


@router.post("", response_model=ExamOut, status_code=status.HTTP_201_CREATED)
def create_exam(
    payload: ExamCreate,
    user: User = Depends(require_teacher_or_admin),
    db: Session = Depends(get_db),
):
    ensure_class_subject_access(db, user, payload.class_id, payload.subject_id)

    sc = db.query(SchoolClass).filter(SchoolClass.id == payload.class_id).first()
    if not sc:
        raise HTTPException(status_code=404, detail="Selected class not found.")
    subj = db.query(Subject).filter(Subject.id == payload.subject_id).first()
    if not subj:
        raise HTTPException(status_code=404, detail="Selected subject not found.")

    if payload.subject_code:
        if normalize_subject_code(payload.subject_code) != normalize_subject_code(subj.code):
            raise HTTPException(
                status_code=400,
                detail=f"Entered subject code '{payload.subject_code}' does not match subject '{subj.name}' ({subj.code}).",
            )

    duplicate = (
        db.query(Exam)
        .filter(
            Exam.class_id == payload.class_id,
            Exam.subject_id == payload.subject_id,
            Exam.name == payload.name.strip(),
        )
        .first()
    )
    if duplicate:
        raise HTTPException(status_code=400, detail="An exam with this name already exists for this class and subject.")

    max_marks = (Decimal(payload.total_questions) * payload.marks_per_correct).quantize(Decimal("0.01"))
    exam = Exam(
        class_id=payload.class_id,
        subject_id=payload.subject_id,
        created_by=user.id,
        name=payload.name.strip(),
        total_questions=payload.total_questions,
        marks_per_correct=payload.marks_per_correct,
        negative_marks=payload.negative_marks,
        max_marks=max_marks,
        status="draft",
    )
    db.add(exam)
    db.commit()
    db.refresh(exam)
    return _exam_to_out(db, exam)


@router.get("/{exam_id}", response_model=ExamOut)
def get_exam(
    exam_id: int,
    user: User = Depends(require_teacher_or_admin),
    db: Session = Depends(get_db),
):
    exam = _get_exam_or_404(db, exam_id)
    ensure_class_subject_access(db, user, exam.class_id, exam.subject_id)
    return _exam_to_out(db, exam)


# --- Master OMR Answer Key workflow ---

@router.post("/{exam_id}/master-key/upload", response_model=MasterAnswerKeyOut, status_code=status.HTTP_201_CREATED)
async def upload_master_answer_sheet(
    exam_id: int,
    file: UploadFile = File(..., description="Upload ONE master OMR answer sheet (image or 1-page PDF)"),
    user: User = Depends(require_teacher_or_admin),
    db: Session = Depends(get_db),
):
    exam = _get_exam_or_404(db, exam_id)
    ensure_class_subject_access(db, user, exam.class_id, exam.subject_id)

    try:
        raw_bytes = await file.read()
    finally:
        await file.close()

    filename = file.filename or "master_omr"
    try:
        extracted = await run_in_threadpool(
            extract_master_answer_sheet,
            filename,
            raw_bytes,
            exam.subject.code,
            exam.total_questions,
        )
    except MasterExtractionError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    max_version = (
        db.query(func.max(MasterAnswerKey.version))
        .filter(MasterAnswerKey.exam_id == exam.id)
        .scalar()
        or 0
    )

    # Save strictly as pending_review; NEVER silently replace an active verified master key
    master_key = MasterAnswerKey(
        exam_id=exam.id,
        version=int(max_version) + 1,
        status="pending_review",
        is_active=False,
        filename=extracted.filename,
        file_sha256=extracted.file_sha256,
        extraction_mode=extracted.extraction_mode,
        detected_subject_code=extracted.detected_subject_code,
        master_marker_roll=extracted.ignored_roll_marker,
        rotation_applied=extracted.rotation_applied,
        detected_answers=extracted.detected_answers,
        verified_answers=None,
        issues=extracted.issues,
        blank_questions=extracted.blank_questions,
        multiple_marked_questions=extracted.multiple_marked_questions,
        uncertain_questions=extracted.uncertain_questions,
        original_image=extracted.preview_image_bytes,
        uploaded_by=user.id,
    )
    db.add(master_key)
    db.commit()
    db.refresh(master_key)

    active_key = _get_active_master_key(db, exam.id)
    return _master_key_to_out(master_key, exam.subject.code, active_key)


@router.get("/{exam_id}/master-key", response_model=ExamMasterKeyStateOut)
def get_master_key_state(
    exam_id: int,
    user: User = Depends(require_teacher_or_admin),
    db: Session = Depends(get_db),
):
    exam = _get_exam_or_404(db, exam_id)
    ensure_class_subject_access(db, user, exam.class_id, exam.subject_id)

    versions = (
        db.query(MasterAnswerKey)
        .filter(MasterAnswerKey.exam_id == exam.id)
        .order_by(MasterAnswerKey.version.desc())
        .all()
    )
    active_key = next((k for k in versions if k.is_active and k.status == "verified"), None)
    pending_key = next((k for k in versions if k.status == "pending_review"), None)

    return ExamMasterKeyStateOut(
        active_key=_master_key_to_out(active_key, exam.subject.code, active_key) if active_key else None,
        pending_key=_master_key_to_out(pending_key, exam.subject.code, active_key) if pending_key else None,
        versions=[_master_key_to_out(k, exam.subject.code, active_key) for k in versions],
    )


@router.get("/{exam_id}/master-key/{key_id}/image")
def get_master_key_image(
    exam_id: int,
    key_id: int,
    user: User = Depends(require_teacher_or_admin),
    db: Session = Depends(get_db),
):
    exam = _get_exam_or_404(db, exam_id)
    ensure_class_subject_access(db, user, exam.class_id, exam.subject_id)
    key = (
        db.query(MasterAnswerKey)
        .filter(MasterAnswerKey.id == key_id, MasterAnswerKey.exam_id == exam.id)
        .first()
    )
    if not key or not key.original_image:
        raise HTTPException(status_code=404, detail="Master key image not found.")
    return Response(content=bytes(key.original_image), media_type="image/png")


@router.post("/{exam_id}/master-key/{key_id}/confirm", response_model=MasterAnswerKeyOut)
def confirm_master_answer_key(
    exam_id: int,
    key_id: int,
    payload: MasterKeyConfirmRequest,
    user: User = Depends(require_teacher_or_admin),
    db: Session = Depends(get_db),
):
    exam = _get_exam_or_404(db, exam_id)
    ensure_class_subject_access(db, user, exam.class_id, exam.subject_id)

    key = (
        db.query(MasterAnswerKey)
        .filter(MasterAnswerKey.id == key_id, MasterAnswerKey.exam_id == exam.id)
        .first()
    )
    if not key:
        raise HTTPException(status_code=404, detail="Master answer key draft not found.")
    if key.status != "pending_review":
        raise HTTPException(status_code=400, detail="Only pending master answer keys can be confirmed.")

    # Strict subject code validation
    expected_norm = normalize_subject_code(exam.subject.code)
    detected_norm = normalize_subject_code(key.detected_subject_code)
    if not detected_norm or detected_norm != expected_norm:
        raise HTTPException(
            status_code=400,
            detail=(
                f"Cannot save master answer key: detected subject code '{detected_norm or 'unreadable'}' "
                f"does not match exam subject code '{expected_norm}'."
            ),
        )

    # Validate every required question 1..total_questions has a single valid option (A-F)
    normalized_answers: dict[str, str] = {}
    int_key_map: dict[int, str] = {}
    invalid_questions: list[str] = []
    for q_num in range(1, exam.total_questions + 1):
        q_key = str(q_num)
        raw_opt = str(payload.verified_answers.get(q_key, "")).strip().upper()
        if not VALID_OPTION_RE.match(raw_opt):
            invalid_questions.append(q_key)
        else:
            normalized_answers[q_key] = raw_opt
            int_key_map[q_num] = raw_opt

    if invalid_questions:
        raise HTTPException(
            status_code=400,
            detail=(
                "Select exactly one valid option (A–F) for every question before saving. "
                f"Invalid/missing: Q{', Q'.join(invalid_questions)}."
            ),
        )

    existing_active = _get_active_master_key(db, exam.id)
    if existing_active and existing_active.id != key.id:
        if not payload.confirm_replace:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=(
                    f"A verified master answer key (v{existing_active.version}) already exists for this exam. "
                    "To replace it and preserve previous evaluation history, confirm replacement with a reason."
                ),
            )
        reason = (payload.update_reason or "").strip()
        if not reason:
            raise HTTPException(
                status_code=400,
                detail="Please provide a reason for replacing the existing master answer key.",
            )
    else:
        reason = (payload.update_reason or "").strip() or None

    try:
        if existing_active and existing_active.id != key.id:
            existing_subs = (
                db.query(OMRSubmission)
                .filter(OMRSubmission.exam_id == exam.id)
                .all()
            )
            if existing_subs:
                history = EvaluationHistory(
                    exam_id=exam.id,
                    master_key_id=existing_active.id,
                    master_key_version=existing_active.version,
                    reason=f"Replaced master key v{existing_active.version} with v{key.version}: {reason}",
                    submissions_count=len(existing_subs),
                    snapshot=_build_evaluation_snapshot(existing_subs),
                    archived_by=user.id,
                    archived_at=_utcnow(),
                )
                db.add(history)

            existing_active.status = "superseded"
            existing_active.is_active = False
            existing_active.superseded_by_id = key.id

            # Re-evaluate all previously evaluated/needs_review student sheets against the new key
            for sub in existing_subs:
                if sub.status == "rejected":
                    continue
                student_answers: dict[str, list[str]] = {}
                uncertain_set: set[str] = set()
                corrected_map: dict[int, str] = {}
                for ans in sub.answers:
                    student_answers[str(ans.question_number)] = list(ans.marked_options or [])
                    if ans.detected_status == "uncertain":
                        uncertain_set.add(str(ans.question_number))
                    if ans.corrected_option:
                        corrected_map[ans.question_number] = ans.corrected_option

                summary = evaluate_against_master_key(
                    student_answers=student_answers,
                    uncertain_questions=uncertain_set,
                    master_key=int_key_map,
                    marks_per_correct=Decimal(str(exam.marks_per_correct)),
                    negative_marks=Decimal(str(exam.negative_marks)),
                    corrected_answers=corrected_map,
                )
                by_q = {q.question_number: q for q in summary.questions}
                for ans in sub.answers:
                    eq = by_q.get(ans.question_number)
                    if eq:
                        ans.correct_option = eq.correct_option
                        ans.is_correct = eq.is_correct
                        ans.marks_awarded = eq.marks_awarded
                sub.total_questions = summary.total_questions
                sub.correct_count = summary.correct_count
                sub.incorrect_count = summary.incorrect_count
                sub.unanswered_count = summary.unanswered_count
                sub.marks_obtained = summary.marks_obtained
                sub.max_marks = summary.max_marks
                sub.percentage = summary.percentage

        # Sync exam_questions to the verified master key
        db.query(ExamQuestion).filter(ExamQuestion.exam_id == exam.id).delete()
        for q_num, opt in int_key_map.items():
            db.add(
                ExamQuestion(
                    exam_id=exam.id,
                    question_number=q_num,
                    correct_option=opt,
                    marks=exam.marks_per_correct,
                )
            )

        key.status = "verified"
        key.is_active = True
        key.verified_answers = normalized_answers
        key.verified_by = user.id
        key.verified_at = _utcnow()
        key.update_reason = reason

        if exam.status == "draft":
            exam.status = "key_ready"

        db.commit()
        db.refresh(key)
    except Exception:
        db.rollback()
        raise

    return _master_key_to_out(key, exam.subject.code, key)


@router.get("/{exam_id}/evaluation-history", response_model=list[EvaluationHistoryItemOut])
def get_evaluation_history(
    exam_id: int,
    user: User = Depends(require_teacher_or_admin),
    db: Session = Depends(get_db),
):
    exam = _get_exam_or_404(db, exam_id)
    ensure_class_subject_access(db, user, exam.class_id, exam.subject_id)
    rows = (
        db.query(EvaluationHistory)
        .filter(EvaluationHistory.exam_id == exam.id)
        .order_by(EvaluationHistory.archived_at.desc())
        .all()
    )
    return [
        EvaluationHistoryItemOut(
            id=r.id,
            exam_id=r.exam_id,
            master_key_id=r.master_key_id,
            master_key_version=r.master_key_version,
            reason=r.reason,
            submissions_count=r.submissions_count,
            archived_by=r.archived_by,
            archived_at=r.archived_at,
            snapshot=list(r.snapshot or []),
        )
        for r in rows
    ]


# --- Student Bulk Upload & Evaluation ---

@router.post("/{exam_id}/submissions/upload", response_model=StudentBatchUploadResponse)
async def upload_student_submissions(
    exam_id: int,
    files: list[UploadFile] = File(..., description="Bulk upload student OMR images or PDFs"),
    user: User = Depends(require_teacher_or_admin),
    db: Session = Depends(get_db),
):
    exam = _get_exam_or_404(db, exam_id)
    ensure_class_subject_access(db, user, exam.class_id, exam.subject_id)

    active_key = _get_active_master_key(db, exam.id)
    if not active_key or not active_key.verified_answers:
        raise HTTPException(
            status_code=400,
            detail="Upload and verify the master OMR answer key before uploading student sheets.",
        )

    if not files:
        raise HTTPException(status_code=400, detail="Please upload at least one student OMR sheet.")
    if len(files) > MAX_STUDENT_FILES_PER_BATCH:
        raise HTTPException(
            status_code=400,
            detail=f"You can upload up to {MAX_STUDENT_FILES_PER_BATCH} student files per batch.",
        )

    master_key_map = {int(k): v.strip().upper() for k, v in active_key.verified_answers.items()}
    master_hashes = {
        row.file_sha256
        for row in db.query(MasterAnswerKey.file_sha256)
        .filter(MasterAnswerKey.exam_id == exam.id)
        .all()
    }
    expected_subj = normalize_subject_code(exam.subject.code)

    batch = OMRBatch(
        exam_id=exam.id,
        uploaded_by=user.id,
        status="processing",
        total_files=len(files),
        total_sheets=0,
        processed_sheets=0,
        failed_sheets=0,
    )
    db.add(batch)
    db.commit()
    db.refresh(batch)

    outcomes: list[BatchUploadItemOutcome] = []
    processed = 0
    failed = 0
    total_sheets = 0

    for upload in files:
        try:
            raw_bytes = await upload.read()
        finally:
            await upload.close()

        filename = upload.filename or "student_sheet"
        sheets = await run_in_threadpool(extract_student_sheets_from_file, filename, raw_bytes)

        for sheet in sheets:
            total_sheets += 1

            # Prevent accidentally evaluating the master answer key sheet as a student sheet
            if sheet.file_sha256 in master_hashes:
                failed += 1
                outcomes.append(
                    BatchUploadItemOutcome(
                        filename=sheet.filename,
                        page_number=sheet.page_number,
                        outcome="rejected",
                        roll_number=None,
                        subject_code=sheet.subject_code,
                        evaluation_stopped=True,
                        message="Rejected: this file matches the exam's master answer key sheet and cannot be evaluated as a student submission.",
                    )
                )
                continue

            if not sheet.ok:
                failed += 1
                outcomes.append(
                    BatchUploadItemOutcome(
                        filename=sheet.filename,
                        page_number=sheet.page_number,
                        outcome="rejected",
                        evaluation_stopped=True,
                        message=sheet.issues[0] if sheet.issues else "Could not read bubbles from student sheet.",
                    )
                )
                continue

            dup_file = (
                db.query(OMRSubmission)
                .filter(
                    OMRSubmission.exam_id == exam.id,
                    OMRSubmission.file_sha256 == sheet.file_sha256,
                    OMRSubmission.page_number == sheet.page_number,
                )
                .first()
            )
            if dup_file:
                failed += 1
                outcomes.append(
                    BatchUploadItemOutcome(
                        filename=sheet.filename,
                        page_number=sheet.page_number,
                        outcome="skipped",
                        roll_number=sheet.roll_number,
                        subject_code=sheet.subject_code,
                        message="Duplicate file: this sheet was already uploaded for this exam.",
                        submission_id=dup_file.id,
                    )
                )
                continue

            detected_subj = normalize_subject_code(sheet.subject_code)

            # Subject code mismatch STOPS evaluation immediately — zero marks awarded
            if not detected_subj or detected_subj != expected_subj:
                failed += 1
                reason = (
                    f"Evaluation stopped: subject code mismatch (detected '{detected_subj or 'unreadable'}', expected '{expected_subj}')."
                )
                sub = OMRSubmission(
                    batch_id=batch.id,
                    exam_id=exam.id,
                    student_profile_id=None,
                    filename=sheet.filename,
                    page_number=sheet.page_number,
                    file_sha256=sheet.file_sha256,
                    detected_roll_number=sheet.roll_number,
                    detected_subject_code=detected_subj or None,
                    status="rejected",
                    rotation_applied=sheet.rotation_applied,
                    issues=[reason, *sheet.issues],
                    total_questions=exam.total_questions,
                    correct_count=0,
                    incorrect_count=0,
                    unanswered_count=0,
                    marks_obtained=Decimal("0.00"),
                    max_marks=exam.max_marks,
                    percentage=Decimal("0.00"),
                    original_image=sheet.preview_image_bytes,
                )
                db.add(sub)
                db.commit()
                db.refresh(sub)
                outcomes.append(
                    BatchUploadItemOutcome(
                        filename=sheet.filename,
                        page_number=sheet.page_number,
                        outcome="rejected",
                        roll_number=sheet.roll_number,
                        subject_code=detected_subj or None,
                        evaluation_stopped=True,
                        message=reason,
                        submission_id=sub.id,
                    )
                )
                continue

            student_profile = None
            issues = list(sheet.issues)
            if sheet.roll_number:
                student_profile = (
                    db.query(StudentProfile)
                    .filter(
                        StudentProfile.class_id == exam.class_id,
                        StudentProfile.roll_number == sheet.roll_number,
                    )
                    .first()
                )
                if student_profile:
                    dup_student = (
                        db.query(OMRSubmission)
                        .filter(
                            OMRSubmission.exam_id == exam.id,
                            OMRSubmission.student_profile_id == student_profile.id,
                        )
                        .first()
                    )
                    if dup_student:
                        failed += 1
                        outcomes.append(
                            BatchUploadItemOutcome(
                                filename=sheet.filename,
                                page_number=sheet.page_number,
                                outcome="skipped",
                                roll_number=sheet.roll_number,
                                subject_code=detected_subj,
                                message=f"Duplicate submission: student roll '{sheet.roll_number}' already has a submission for this exam.",
                                submission_id=dup_student.id,
                            )
                        )
                        continue
                else:
                    issues.append(
                        f"Roll number '{sheet.roll_number}' is not yet linked to a student profile in this class."
                    )
            else:
                issues.append("Student roll number could not be read.")

            summary = evaluate_against_master_key(
                student_answers=sheet.answers,
                uncertain_questions=set(sheet.uncertain_questions),
                master_key=master_key_map,
                marks_per_correct=Decimal(str(exam.marks_per_correct)),
                negative_marks=Decimal(str(exam.negative_marks)),
            )

            sub_status = "needs_review" if (summary.needs_review or not sheet.roll_number) else "evaluated"
            sub = OMRSubmission(
                batch_id=batch.id,
                exam_id=exam.id,
                student_profile_id=student_profile.id if student_profile else None,
                filename=sheet.filename,
                page_number=sheet.page_number,
                file_sha256=sheet.file_sha256,
                detected_roll_number=sheet.roll_number,
                detected_subject_code=detected_subj,
                status=sub_status,
                rotation_applied=sheet.rotation_applied,
                issues=issues,
                total_questions=summary.total_questions,
                correct_count=summary.correct_count,
                incorrect_count=summary.incorrect_count,
                unanswered_count=summary.unanswered_count,
                marks_obtained=summary.marks_obtained,
                max_marks=summary.max_marks,
                percentage=summary.percentage,
                original_image=sheet.preview_image_bytes,
            )
            try:
                db.add(sub)
                db.flush()
                for eq in summary.questions:
                    db.add(
                        SubmissionAnswer(
                            submission_id=sub.id,
                            question_number=eq.question_number,
                            detected_option=eq.detected_option,
                            detected_status=eq.detected_status,
                            marked_options=eq.marked_options,
                            corrected_option=eq.corrected_option,
                            correct_option=eq.correct_option,
                            is_correct=eq.is_correct,
                            marks_awarded=eq.marks_awarded,
                        )
                    )
                if exam.status == "key_ready":
                    exam.status = "evaluating"
                db.commit()
                db.refresh(sub)
            except Exception:
                db.rollback()
                raise

            processed += 1
            outcomes.append(
                BatchUploadItemOutcome(
                    filename=sheet.filename,
                    page_number=sheet.page_number,
                    outcome="needs_review" if sub_status == "needs_review" else "evaluated",
                    roll_number=sheet.roll_number,
                    subject_code=detected_subj,
                    evaluation_stopped=False,
                    message=(
                        f"Evaluated: {summary.correct_count} correct, {summary.incorrect_count} incorrect, "
                        f"{summary.unanswered_count} unanswered ({summary.marks_obtained}/{summary.max_marks})."
                    ),
                    submission_id=sub.id,
                )
            )

    batch.total_sheets = total_sheets
    batch.processed_sheets = processed
    batch.failed_sheets = failed
    batch.status = "completed" if processed > 0 or failed == 0 else "failed"
    batch.completed_at = _utcnow()
    db.commit()

    return StudentBatchUploadResponse(
        batch_id=batch.id,
        exam_id=exam.id,
        total_files=len(files),
        total_sheets=total_sheets,
        processed_sheets=processed,
        failed_sheets=failed,
        items=outcomes,
    )


@router.get("/{exam_id}/results", response_model=ExamResultsOut)
def get_exam_results(
    exam_id: int,
    user: User = Depends(require_teacher_or_admin),
    db: Session = Depends(get_db),
):
    exam = _get_exam_or_404(db, exam_id)
    ensure_class_subject_access(db, user, exam.class_id, exam.subject_id)

    active_key = _get_active_master_key(db, exam.id)
    subs = (
        db.query(OMRSubmission)
        .filter(OMRSubmission.exam_id == exam.id)
        .order_by(OMRSubmission.created_at.desc())
        .all()
    )
    return ExamResultsOut(
        exam=_exam_to_out(db, exam),
        active_master_key=_master_key_to_out(active_key, exam.subject.code, active_key) if active_key else None,
        submissions=[_submission_to_out(s) for s in subs],
    )


@router.get("/{exam_id}/submissions/{submission_id}/image")
def get_submission_image(
    exam_id: int,
    submission_id: int,
    user: User = Depends(require_teacher_or_admin),
    db: Session = Depends(get_db),
):
    exam = _get_exam_or_404(db, exam_id)
    ensure_class_subject_access(db, user, exam.class_id, exam.subject_id)
    sub = (
        db.query(OMRSubmission)
        .filter(OMRSubmission.id == submission_id, OMRSubmission.exam_id == exam.id)
        .first()
    )
    if not sub or not sub.original_image:
        raise HTTPException(status_code=404, detail="Student submission image not found.")
    return Response(content=bytes(sub.original_image), media_type="image/png")
