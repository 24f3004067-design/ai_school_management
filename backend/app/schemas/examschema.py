from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, Field, field_validator

# --- Academics ---


class AssignedPairOut(BaseModel):
    class_id: int
    class_name: str
    section: str
    academic_year: str
    subject_id: int
    subject_name: str
    subject_code: str


class CurrentUserOut(BaseModel):
    id: int
    username: str
    email: str
    role: str
    assignments: list[AssignedPairOut] = Field(default_factory=list)


class ClassCreate(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    section: str = Field(min_length=1, max_length=20)
    academic_year: str = Field(min_length=4, max_length=20)


class ClassOut(BaseModel):
    id: int
    name: str
    section: str
    academic_year: str

    model_config = {"from_attributes": True}


class SubjectCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    code: str = Field(min_length=1, max_length=10)

    @field_validator("code")
    @classmethod
    def normalize_code(cls, v: str) -> str:
        return v.strip().upper()


class SubjectOut(BaseModel):
    id: int
    name: str
    code: str

    model_config = {"from_attributes": True}


class TeacherAssignmentCreate(BaseModel):
    teacher_id: int
    class_id: int
    subject_id: int


class TeacherAssignmentOut(BaseModel):
    id: int
    teacher_id: int
    class_id: int
    subject_id: int

    model_config = {"from_attributes": True}


class StudentProfileCreate(BaseModel):
    user_id: int
    class_id: int
    roll_number: str = Field(min_length=1, max_length=4)


class StudentProfileOut(BaseModel):
    id: int
    user_id: int
    class_id: int
    roll_number: str

    model_config = {"from_attributes": True}


# --- Exams ---


class ExamCreate(BaseModel):
    class_id: int
    subject_id: int
    subject_code: str | None = Field(default=None, max_length=10)
    name: str = Field(min_length=2, max_length=150)
    total_questions: int = Field(ge=1, le=200)
    marks_per_correct: Decimal = Field(default=Decimal("1.00"), gt=0, le=100)
    negative_marks: Decimal = Field(default=Decimal("0.00"), ge=0, le=100)


class ExamOut(BaseModel):
    id: int
    class_id: int
    class_label: str
    subject_id: int
    subject_name: str
    subject_code: str
    name: str
    total_questions: int
    marks_per_correct: float
    negative_marks: float
    max_marks: float
    status: str
    has_verified_master_key: bool
    active_master_key_version: int | None = None
    submission_count: int = 0
    created_at: datetime


# --- Master OMR Answer Key ---


class MasterAnswerKeyOut(BaseModel):
    id: int
    exam_id: int
    version: int
    status: Literal["pending_review", "verified", "superseded"]
    is_active: bool
    filename: str
    extraction_mode: str | None = None
    expected_subject_code: str
    detected_subject_code: str | None = None
    subject_code_matches: bool
    master_marker_roll: str | None = None
    rotation_applied: int
    detected_answers: dict[str, list[str]]
    verified_answers: dict[str, str] | None = None
    blank_questions: list[str]
    multiple_marked_questions: list[str]
    uncertain_questions: list[str]
    issues: list[str]
    can_auto_confirm: bool
    has_existing_active_key: bool = False
    existing_active_version: int | None = None
    update_reason: str | None = None
    verified_at: datetime | None = None
    created_at: datetime
    image_url: str


class ExamMasterKeyStateOut(BaseModel):
    active_key: MasterAnswerKeyOut | None = None
    pending_key: MasterAnswerKeyOut | None = None
    versions: list[MasterAnswerKeyOut] = Field(default_factory=list)


class MasterKeyConfirmRequest(BaseModel):
    verified_answers: dict[str, str]
    confirm_replace: bool = False
    update_reason: str | None = Field(default=None, max_length=255)


# --- Student Submissions & Evaluation ---


class SubmissionAnswerOut(BaseModel):
    question_number: int
    student_answer: str | None
    marked_options: list[str]
    detected_status: str
    correct_answer: str | None
    is_correct: bool | None
    result_symbol: str  # "✓" | "✕" | "—"
    marks_awarded: float


class StudentSubmissionOut(BaseModel):
    id: int
    exam_id: int
    batch_id: int
    student_profile_id: int | None = None
    filename: str
    page_number: int
    roll_number: str | None = None
    subject_code: str | None = None
    status: str
    evaluation_stopped: bool = False
    rotation_applied: int = 0
    issues: list[str] = Field(default_factory=list)
    total_questions: int
    correct_count: int
    incorrect_count: int
    unanswered_count: int
    marks_obtained: float
    max_marks: float
    percentage: float
    answers: list[SubmissionAnswerOut] = Field(default_factory=list)
    image_url: str | None = None
    created_at: datetime


class BatchUploadItemOutcome(BaseModel):
    filename: str
    page_number: int
    outcome: Literal["evaluated", "needs_review", "rejected", "skipped"]
    roll_number: str | None = None
    subject_code: str | None = None
    evaluation_stopped: bool = False
    message: str
    submission_id: int | None = None


class StudentBatchUploadResponse(BaseModel):
    batch_id: int
    exam_id: int
    total_files: int
    total_sheets: int
    processed_sheets: int
    failed_sheets: int
    items: list[BatchUploadItemOutcome]


class ExamResultsOut(BaseModel):
    exam: ExamOut
    active_master_key: MasterAnswerKeyOut | None = None
    submissions: list[StudentSubmissionOut] = Field(default_factory=list)


class EvaluationHistoryItemOut(BaseModel):
    id: int
    exam_id: int
    master_key_id: int
    master_key_version: int
    reason: str
    submissions_count: int
    archived_by: int
    archived_at: datetime
    snapshot: list[dict]
