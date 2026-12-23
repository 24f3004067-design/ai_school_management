"""Exam, master OMR answer key, student submission, and evaluation history models."""

from datetime import datetime, timezone

from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Enum,
    ForeignKey,
    Integer,
    JSON,
    LargeBinary,
    Numeric,
    String,
    Text,
    UniqueConstraint,
)

ExamStatusEnum = Enum("draft", "key_ready", "evaluating", "published", name="exam_status")
OMRBatchStatusEnum = Enum("queued", "processing", "completed", "failed", name="omr_batch_status")
OMRSubmissionStatusEnum = Enum(
    "needs_review", "evaluated", "verified", "rejected", name="omr_submission_status"
)
OMRAnswerDetectionStatusEnum = Enum(
    "valid", "blank", "multiple_marked", "uncertain", name="omr_answer_detection_status"
)
from sqlalchemy.orm import relationship

from app.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Exam(Base):
    __tablename__ = "exams"
    __table_args__ = (
        UniqueConstraint("class_id", "subject_id", "name", name="uq_exams_class_subject_name"),
    )

    id = Column(Integer, primary_key=True, index=True)
    class_id = Column(Integer, ForeignKey("classes.id"), nullable=False, index=True)
    subject_id = Column(Integer, ForeignKey("subjects.id"), nullable=False, index=True)
    created_by = Column(Integer, ForeignKey("users.id"), nullable=False)
    name = Column(String(150), nullable=False)
    total_questions = Column(Integer, nullable=False)
    marks_per_correct = Column(Numeric(6, 2), nullable=False, default=1)
    negative_marks = Column(Numeric(6, 2), nullable=False, default=0)
    max_marks = Column(Numeric(8, 2), nullable=False)
    status = Column(ExamStatusEnum, nullable=False, default="draft")
    published_at = Column(DateTime(timezone=True), nullable=True)
    published_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)

    school_class = relationship("SchoolClass")
    subject = relationship("Subject")
    questions = relationship("ExamQuestion", back_populates="exam", cascade="all, delete-orphan")
    master_keys = relationship("MasterAnswerKey", back_populates="exam", cascade="all, delete-orphan")
    submissions = relationship("OMRSubmission", back_populates="exam", cascade="all, delete-orphan")
    evaluation_history = relationship("EvaluationHistory", back_populates="exam", cascade="all, delete-orphan")


class ExamQuestion(Base):
    __tablename__ = "exam_questions"
    __table_args__ = (
        UniqueConstraint("exam_id", "question_number", name="uq_exam_questions_exam_qnum"),
    )

    id = Column(Integer, primary_key=True, index=True)
    exam_id = Column(Integer, ForeignKey("exams.id"), nullable=False, index=True)
    question_number = Column(Integer, nullable=False)
    correct_option = Column(String(1), nullable=False)
    marks = Column(Numeric(6, 2), nullable=True)

    exam = relationship("Exam", back_populates="questions")


class MasterAnswerKey(Base):
    """Stores versioned master OMR answer sheets (one active verified key per exam)."""

    __tablename__ = "master_answer_keys"
    __table_args__ = (
        UniqueConstraint("exam_id", "version", name="uq_master_answer_keys_exam_version"),
    )

    id = Column(Integer, primary_key=True, index=True)
    exam_id = Column(Integer, ForeignKey("exams.id"), nullable=False, index=True)
    version = Column(Integer, nullable=False)
    status = Column(String(16), nullable=False, default="pending_review")  # pending_review | verified | superseded
    is_active = Column(Boolean, nullable=False, default=False)
    filename = Column(String(255), nullable=False)
    file_sha256 = Column(String(64), nullable=False, index=True)
    extraction_mode = Column(String(24), nullable=True)
    detected_subject_code = Column(String(20), nullable=True)
    # Kept strictly separate from student_profiles; never treated as a student roll number.
    master_marker_roll = Column(String(20), nullable=True)
    rotation_applied = Column(Integer, nullable=False, default=0)
    detected_answers = Column(JSON, nullable=False, default=dict)
    verified_answers = Column(JSON, nullable=True)
    issues = Column(JSON, nullable=False, default=list)
    blank_questions = Column(JSON, nullable=False, default=list)
    multiple_marked_questions = Column(JSON, nullable=False, default=list)
    uncertain_questions = Column(JSON, nullable=False, default=list)
    original_image = Column(LargeBinary, nullable=True)
    uploaded_by = Column(Integer, ForeignKey("users.id"), nullable=False)
    verified_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    verified_at = Column(DateTime(timezone=True), nullable=True)
    superseded_by_id = Column(Integer, ForeignKey("master_answer_keys.id"), nullable=True)
    update_reason = Column(String(255), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)

    exam = relationship("Exam", back_populates="master_keys")


class OMRBatch(Base):
    __tablename__ = "omr_batches"

    id = Column(Integer, primary_key=True, index=True)
    exam_id = Column(Integer, ForeignKey("exams.id"), nullable=False, index=True)
    uploaded_by = Column(Integer, ForeignKey("users.id"), nullable=False)
    status = Column(OMRBatchStatusEnum, nullable=False, default="processing")
    total_files = Column(Integer, nullable=False, default=0)
    total_sheets = Column(Integer, nullable=False, default=0)
    processed_sheets = Column(Integer, nullable=False, default=0)
    failed_sheets = Column(Integer, nullable=False, default=0)
    error_message = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)
    completed_at = Column(DateTime(timezone=True), nullable=True)


class OMRSubmission(Base):
    __tablename__ = "omr_submissions"
    __table_args__ = (
        UniqueConstraint("exam_id", "file_sha256", "page_number", name="uq_omr_submissions_file"),
        UniqueConstraint("exam_id", "student_profile_id", name="uq_omr_submissions_student"),
    )

    id = Column(Integer, primary_key=True, index=True)
    batch_id = Column(Integer, ForeignKey("omr_batches.id"), nullable=False, index=True)
    exam_id = Column(Integer, ForeignKey("exams.id"), nullable=False, index=True)
    student_profile_id = Column(Integer, ForeignKey("student_profiles.id"), nullable=True)
    filename = Column(String(255), nullable=False)
    page_number = Column(Integer, nullable=False, default=1)
    file_sha256 = Column(String(64), nullable=False)
    detected_roll_number = Column(String(16), nullable=True)
    corrected_roll_number = Column(String(16), nullable=True)
    detected_subject_code = Column(String(16), nullable=True)
    corrected_subject_code = Column(String(16), nullable=True)
    status = Column(OMRSubmissionStatusEnum, nullable=False, default="needs_review")
    rotation_applied = Column(Integer, nullable=False, default=0)
    issues = Column(JSON, nullable=False, default=list)
    total_questions = Column(Integer, nullable=False, default=0)
    correct_count = Column(Integer, nullable=False, default=0)
    incorrect_count = Column(Integer, nullable=False, default=0)
    unanswered_count = Column(Integer, nullable=False, default=0)
    marks_obtained = Column(Numeric(8, 2), nullable=False, default=0)
    max_marks = Column(Numeric(8, 2), nullable=False, default=0)
    percentage = Column(Numeric(5, 2), nullable=False, default=0)
    verified_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    verified_at = Column(DateTime(timezone=True), nullable=True)
    original_image = Column(LargeBinary, nullable=True)
    aligned_image = Column(LargeBinary, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)

    exam = relationship("Exam", back_populates="submissions")
    answers = relationship("SubmissionAnswer", back_populates="submission", cascade="all, delete-orphan")


class SubmissionAnswer(Base):
    __tablename__ = "submission_answers"
    __table_args__ = (
        UniqueConstraint("submission_id", "question_number", name="uq_submission_answers_qnum"),
    )

    id = Column(Integer, primary_key=True, index=True)
    submission_id = Column(Integer, ForeignKey("omr_submissions.id"), nullable=False, index=True)
    question_number = Column(Integer, nullable=False)
    detected_option = Column(String(1), nullable=True)
    detected_status = Column(OMRAnswerDetectionStatusEnum, nullable=False)
    marked_options = Column(JSON, nullable=False, default=list)
    corrected_option = Column(String(1), nullable=True)
    correct_option = Column(String(1), nullable=True)
    is_correct = Column(Boolean, nullable=True)
    marks_awarded = Column(Numeric(6, 2), nullable=False, default=0)

    submission = relationship("OMRSubmission", back_populates="answers")


class EvaluationHistory(Base):
    """Immutable snapshot of previous student evaluations archived when a master key is replaced."""

    __tablename__ = "evaluation_history"

    id = Column(Integer, primary_key=True, index=True)
    exam_id = Column(Integer, ForeignKey("exams.id"), nullable=False, index=True)
    master_key_id = Column(Integer, ForeignKey("master_answer_keys.id"), nullable=False)
    master_key_version = Column(Integer, nullable=False)
    reason = Column(String(255), nullable=False)
    submissions_count = Column(Integer, nullable=False, default=0)
    snapshot = Column(JSON, nullable=False, default=list)
    archived_by = Column(Integer, ForeignKey("users.id"), nullable=False)
    archived_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)

    exam = relationship("Exam", back_populates="evaluation_history")
