from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, Field, field_validator


class AnswerKeyCreate(BaseModel):
    question_number: int = Field(ge=1, le=500)
    correct_answer: str = Field(min_length=1, max_length=10)
    marks: Decimal = Field(gt=0, le=1000)
    chapter: str | None = Field(default=None, max_length=150)
    concept: str | None = Field(default=None, max_length=150)

    @field_validator("correct_answer")
    @classmethod
    def normalize_answer(cls, v: str) -> str:
        cleaned = v.strip().upper()
        if not cleaned:
            raise ValueError("correct_answer cannot be blank")
        return cleaned


class AnswerKeyBulkCreate(BaseModel):
    questions: list[AnswerKeyCreate] = Field(min_length=1, max_length=200)


class AnswerKeyUpdate(BaseModel):
    question_number: int | None = Field(default=None, ge=1, le=500)
    correct_answer: str | None = Field(default=None, min_length=1, max_length=10)
    marks: Decimal | None = Field(default=None, gt=0, le=1000)
    chapter: str | None = Field(default=None, max_length=150)
    concept: str | None = Field(default=None, max_length=150)

    @field_validator("correct_answer")
    @classmethod
    def normalize_answer(cls, v: str | None) -> str | None:
        if v is None:
            return None
        cleaned = v.strip().upper()
        if not cleaned:
            raise ValueError("correct_answer cannot be blank")
        return cleaned


class AnswerKeyResponse(BaseModel):
    id: int
    exam_id: int
    question_number: int
    correct_answer: str
    marks: float
    chapter: str | None
    concept: str | None
    created_at: datetime | None
    updated_at: datetime | None

    model_config = {"from_attributes": True}


class AnswerKeySubmitResponse(BaseModel):
    exam_id: int
    status: str
    question_count: int
    total_marks: float
