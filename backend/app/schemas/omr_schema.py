from datetime import datetime

from pydantic import BaseModel


class OMRSubmissionItem(BaseModel):
    id: int
    exam_id: int
    uploaded_by: int
    filename: str
    image_path: str
    status: str


class OMRBulkUploadResponse(BaseModel):
    exam_id: int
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
