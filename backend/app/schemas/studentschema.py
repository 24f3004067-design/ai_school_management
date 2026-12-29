from datetime import datetime

from pydantic import BaseModel, Field


class StudentCreate(BaseModel):
    user_id: int = Field(gt=0)
    roll_number: str = Field(min_length=1, max_length=50)
    class_name: str = Field(min_length=1, max_length=30)
    section: str | None = Field(default=None, max_length=20)


class StudentUpdate(BaseModel):
    roll_number: str | None = Field(default=None, min_length=1, max_length=50)
    class_name: str | None = Field(default=None, min_length=1, max_length=30)
    section: str | None = Field(default=None, max_length=20)


class StudentResponse(BaseModel):
    id: int
    user_id: int
    username: str
    email: str
    roll_number: str
    class_name: str
    section: str | None
    created_at: datetime | None
    updated_at: datetime | None


class AvailableStudentUser(BaseModel):
    id: int
    username: str
    email: str
    role: str

    model_config = {"from_attributes": True}
