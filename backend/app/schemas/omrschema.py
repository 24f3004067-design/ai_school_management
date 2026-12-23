from typing import Literal

from pydantic import BaseModel, Field


class OMRSheetResult(BaseModel):
    filename: str
    page: int = 1
    status: Literal["success", "review_required", "error"]
    extraction_mode: Literal["standard_template", "generic_layout"] | None = None
    roll_number: str | None = None
    subject_code: str | None = None
    # Each question maps to a list of ALL selected options (e.g. ["A"], ["A", "C"], or [])
    answers: dict[str, list[str]] = Field(default_factory=dict)
    multiple_marked_questions: list[str] = Field(default_factory=list)
    blank_questions: list[str] = Field(default_factory=list)
    uncertain_questions: list[str] = Field(default_factory=list)
    review_required: bool
    issues: list[str] = Field(default_factory=list)
    rotation_applied: int = 0


class OMRExtractResponse(BaseModel):
    status: Literal["success", "partial", "error"]
    results: list[OMRSheetResult]
