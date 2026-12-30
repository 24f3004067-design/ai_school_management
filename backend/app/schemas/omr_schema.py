from datetime import datetime

from pydantic import BaseModel


class OMRSubmissionItem(BaseModel):
    id: int
    filename: str
    status: str


class OMRBulkUploadResponse(BaseModel):
    message: str
    uploaded_count: int
    submissions: list[OMRSubmissionItem]


class OMRSubmissionResponse(BaseModel):
    id: int
    exam_id: int
    student_id: int | None
    uploaded_by: int
    image_path: str
    status: str
    created_at: datetime | None

    model_config = {"from_attributes": True}


class OMRProcessResponse(BaseModel):
    submission_id: int
    exam_id: int
    status: str
    original_image_path: str
    processed_image_path: str
    boundary_detected: bool
    alignment_method: str
    rotation_angle: float
    image_width: int
    image_height: int
    message: str


class IdentifiedStudentInfo(BaseModel):
    id: int
    user_id: int
    username: str
    email: str
    roll_number: str
    class_name: str
    section: str | None


class RollColumnDetail(BaseModel):
    position: int
    detected_digit: str | None
    status: str
    filled_options: list[str]
    uncertain_options: list[str]


class OMRIdentifyStudentResponse(BaseModel):
    submission_id: int
    exam_id: int
    status: str
    processed_image_path: str
    bubbles_detected: int
    digit_columns: int
    detected_roll_number: str | None
    student_identified: bool
    student: IdentifiedStudentInfo | None
    column_details: list[RollColumnDetail]
    issues: list[str]
    message: str


class EvaluatedAnswerItem(BaseModel):
    answer_key_id: int
    question_number: int
    selected_answer: str | None
    correct_answer: str
    is_correct: bool | None
    result_symbol: str  # "✓" | "✕" | "—"
    marks_obtained: float
    max_marks: float
    chapter: str | None
    concept: str | None


class OMREvaluationResponse(BaseModel):
    submission_id: int
    exam_id: int
    student_id: int | None
    student: IdentifiedStudentInfo | None
    status: str
    exam_result_saved: bool
    total_questions: int
    correct_count: int
    incorrect_count: int
    unanswered_count: int
    total_marks: float
    max_marks: float
    percentage: float
    issues: list[str]
    answers: list[EvaluatedAnswerItem]
    message: str


class ExamResultRow(BaseModel):
    id: int
    exam_id: int
    student_id: int
    roll_number: str
    username: str
    email: str
    class_name: str
    section: str | None
    total_marks: float
    percentage: float
    status: str
    updated_at: datetime | None
