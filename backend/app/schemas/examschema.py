from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

ExamStatus = Literal["draft", "pending", "approved", "rejected"]


class ExamCreate(BaseModel):
    title: str = Field(min_length=1, max_length=150)
    subject: str = Field(min_length=1, max_length=100)
    class_name: str = Field(min_length=1, max_length=30)


class ExamUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=150)
    subject: str | None = Field(default=None, min_length=1, max_length=100)
    class_name: str | None = Field(default=None, min_length=1, max_length=30)


class ExamResponse(BaseModel):
    id: int
    title: str
    subject: str
    class_name: str
    created_by: int
    approved_by: int | None
    status: ExamStatus
    created_at: datetime | None
    updated_at: datetime | None

    model_config = {"from_attributes": True}


class ScoreBucket(BaseModel):
    range: str
    count: int


class ChapterGapItem(BaseModel):
    chapter: str
    questions_count: int
    correct_count: int
    total_attempts: int
    accuracy_percentage: float
    gap_level: str


class ConceptGapItem(BaseModel):
    concept: str
    chapter: str
    questions_count: int
    correct_count: int
    total_attempts: int
    accuracy_percentage: float
    gap_level: str


class QuestionAnalyticsItem(BaseModel):
    question_number: int
    correct_answer: str
    chapter: str
    concept: str
    marks: float
    attempts: int
    correct_count: int
    incorrect_count: int
    unanswered_count: int
    accuracy_percentage: float
    difficulty: str


class StudentPerformanceItem(BaseModel):
    student_id: int
    roll_number: str
    username: str
    email: str
    total_marks: float
    max_marks: float
    percentage: float


class ExamIntelligenceResponse(BaseModel):
    exam_id: int
    exam_title: str
    subject: str
    class_name: str
    exam_status: str
    question_count: int
    total_students_evaluated: int
    max_marks: float
    average_marks: float
    average_percentage: float
    highest_marks: float
    lowest_marks: float
    pass_count: int
    fail_count: int
    pass_rate: float
    score_distribution: list[ScoreBucket]
    chapter_gaps: list[ChapterGapItem]
    concept_gaps: list[ConceptGapItem]
    question_analytics: list[QuestionAnalyticsItem]
    top_performers: list[StudentPerformanceItem]
    needs_support: list[StudentPerformanceItem]
    recommendations: list[str]
