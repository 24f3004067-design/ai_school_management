from typing import Literal

import cv2
from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import Response

from app.core.security import get_active_token_payload
from app.schemas.omrschema import OMRExtractResponse, OMRSheetResult
from app.services.omr.pipeline import SheetExtractionResult, process_uploaded_file
from app.services.omr.template import render_omr_sheet

MAX_FILES_PER_BATCH = 25

router = APIRouter(prefix="/omr", tags=["OMR Extraction"])


def _to_schema(item: SheetExtractionResult) -> OMRSheetResult:
    return OMRSheetResult(
        filename=item.filename,
        page=item.page,
        status=item.status,  # type: ignore[arg-type]
        extraction_mode=item.extraction_mode,  # type: ignore[arg-type]
        roll_number=item.roll_number,
        subject_code=item.subject_code,
        answers=item.answers,
        multiple_marked_questions=item.multiple_marked_questions,
        blank_questions=item.blank_questions,
        uncertain_questions=item.uncertain_questions,
        review_required=item.review_required,
        issues=item.issues,
        rotation_applied=item.rotation_applied,
    )


@router.post("/extract", response_model=OMRExtractResponse)
async def extract_omr_sheets(
    files: list[UploadFile] = File(..., description="One or more OMR images (any format) or PDFs"),
    # _token_payload: dict = Depends(get_active_token_payload),
):
    if not files:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please upload at least one OMR sheet image or PDF.",
        )
    if len(files) > MAX_FILES_PER_BATCH:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"You can upload up to {MAX_FILES_PER_BATCH} files at once.",
        )

    extracted: list[SheetExtractionResult] = []
    for upload in files:
        try:
            raw_bytes = await upload.read()
        finally:
            await upload.close()

        filename = upload.filename or "omr_sheet"
        sheet_outputs = await run_in_threadpool(process_uploaded_file, filename, raw_bytes)
        extracted.extend(sheet_outputs)

    results = [_to_schema(item) for item in extracted]
    failed_count = sum(1 for r in results if r.status == "error")

    if failed_count == len(results):
        overall_status: Literal["success", "partial", "error"] = "error"
    elif failed_count > 0:
        overall_status = "partial"
    else:
        overall_status = "success"

    return OMRExtractResponse(status=overall_status, results=results)


@router.get("/template/sample")
def download_sample_template(
    filled: bool = Query(default=True, description="Include sample marked bubbles"),
    _token_payload: dict = Depends(get_active_token_payload),
):
    if filled:
        sample_answers: dict[int, str | list[str] | None] = {
            i: ["A", "C", "B", "D"][(i - 1) % 4] for i in range(1, 21)
        }
        sample_answers[3] = ["A", "C"]  # example multiple selection
        sample_answers[5] = None  # example blank answer
        sheet = render_omr_sheet(roll_number="1001", subject_code="MAT01", answers=sample_answers)
        filename = "ai_school_os_omr_sample_filled.png"
    else:
        sheet = render_omr_sheet()
        filename = "ai_school_os_omr_blank.png"

    ok, buf = cv2.imencode(".png", sheet)
    if not ok:
        raise HTTPException(status_code=500, detail="Could not generate OMR template image.")

    return Response(
        content=buf.tobytes(),
        media_type="image/png",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
