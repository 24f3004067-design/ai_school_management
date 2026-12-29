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
