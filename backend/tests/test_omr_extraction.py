"""Comprehensive tests for standard + layout-agnostic multi-format OMR extraction."""

import cv2
import numpy as np
import pymupdf
from fastapi.testclient import TestClient

from app.core.security import create_access_token
from app.main import app
from app.services.omr.pipeline import process_uploaded_file
from app.services.omr.template import (
    CANVAS_HEIGHT,
    CANVAS_WIDTH,
    get_question_answer_grid,
    render_omr_sheet,
)

client = TestClient(app)


def _auth_headers() -> dict[str, str]:
    token = create_access_token({"sub": "1"})
    return {"Authorization": f"Bearer {token}"}


def _encode(img: np.ndarray, ext: str, params: list[int] | None = None) -> bytes:
    ok, buf = cv2.imencode(ext, img, params or [])
    assert ok, f"Failed to encode {ext}"
    return buf.tobytes()


def _build_custom_numeric_sheet(
    roll: str,
    subj: str,
    answers: dict[int, list[str]],
    *,
    num_questions: int = 10,
    num_options: int = 4,
    letters_inside: bool = False,
) -> np.ndarray:
    """Build a completely custom OMR sheet with NO fiducial markers."""
    width, height = 1100, 1450
    img = np.full((height, width, 3), 255, dtype=np.uint8)
    font = cv2.FONT_HERSHEY_SIMPLEX
    opts = ["A", "B", "C", "D", "E"][:num_options]

    cv2.putText(img, "CUSTOM SCHOOL OMR SHEET", (300, 60), font, 1.0, (25, 25, 25), 2, cv2.LINE_AA)

    # Top-left: Roll number (len(roll) columns x 10 rows)
    r_ox, r_oy, r_dx, r_dy, r_rad = 110, 140, 48, 38, 13
    cv2.putText(img, "ROLL", (105, 110), font, 0.6, (30, 30, 30), 2, cv2.LINE_AA)
    for c_idx, ch in enumerate(roll):
        for r_idx in range(10):
            cx, cy = r_ox + c_idx * r_dx, r_oy + r_idx * r_dy
            cv2.circle(img, (cx, cy), r_rad, (40, 40, 40), 2, cv2.LINE_AA)
            if str(r_idx) == ch:
                cv2.circle(img, (cx, cy), r_rad - 2, (20, 20, 20), -1)

    # Top-right: Numeric subject code (len(subj) columns x 10 rows)
    s_ox, s_oy, s_dx, s_dy, s_rad = 620, 140, 48, 38, 13
    cv2.putText(img, "SUB CODE", (620, 110), font, 0.6, (30, 30, 30), 2, cv2.LINE_AA)
    for c_idx, ch in enumerate(subj):
        for r_idx in range(10):
            cx, cy = s_ox + c_idx * s_dx, s_oy + r_idx * s_dy
            cv2.circle(img, (cx, cy), s_rad, (40, 40, 40), 2, cv2.LINE_AA)
            if str(r_idx) == ch:
                cv2.circle(img, (cx, cy), s_rad - 2, (20, 20, 20), -1)

    # Bottom: Questions in 1 or 2 blocks
    q_oy, q_dy, q_dx, q_rad = 680, 58, 72, 16
    for q_num in range(1, num_questions + 1):
        block = 0 if q_num <= 10 else 1
        row = (q_num - 1) if q_num <= 10 else (q_num - 11)
        bx = 160 if block == 0 else 650
        cy = q_oy + row * q_dy
        cv2.putText(img, f"{q_num:02d}", (bx - 55, cy + 6), font, 0.55, (30, 30, 30), 1, cv2.LINE_AA)
        chosen = set(answers.get(q_num, []))
        for o_idx, opt in enumerate(opts):
            cx = bx + o_idx * q_dx
            cv2.circle(img, (cx, cy), q_rad, (45, 45, 45), 2, cv2.LINE_AA)
            if letters_inside and opt not in chosen:
                cv2.putText(img, opt, (cx - 5, cy + 5), font, 0.42, (120, 120, 120), 1, cv2.LINE_AA)
            if opt in chosen:
                cv2.circle(img, (cx, cy), q_rad - 2, (20, 20, 20), -1)

    return img


def test_standard_template_returns_single_multiple_and_blank_answers():
    answers: dict[int, str | list[str] | None] = {i: ["A", "B", "C", "D"][(i - 1) % 4] for i in range(1, 21)}
    answers[3] = ["A", "C"]  # multiple selected
    answers[7] = ["B", "C", "D"]  # three selected
    answers[12] = None  # blank

    sheet = render_omr_sheet(roll_number="1001", subject_code="MAT01", answers=answers)
    res = process_uploaded_file("std.png", _encode(sheet, ".png"))[0]

    assert res.extraction_mode == "standard_template"
    assert res.roll_number == "1001"
    assert res.subject_code == "MAT01"
    assert res.answers["1"] == ["A"]
    assert res.answers["3"] == ["A", "C"]
    assert res.answers["7"] == ["B", "C", "D"]
    assert res.answers["12"] == []
    assert set(res.multiple_marked_questions) == {"3", "7"}
    assert res.blank_questions == ["12"]
    assert res.review_required is True


def test_standard_template_uncertain_light_mark_flagged():
    answers = {i: "C" for i in range(1, 21)}
    sheet = render_omr_sheet(roll_number="4096", subject_code="ENG10", answers=answers)
    q5 = get_question_answer_grid()[5]
    c_t = next(t for t in q5 if t.label == "C")
    b_t = next(t for t in q5 if t.label == "B")
    cv2.circle(sheet, (c_t.cx, c_t.cy), c_t.radius - 2, (255, 255, 255), -1)
    cv2.circle(sheet, (b_t.cx, b_t.cy), int(b_t.radius * 0.38), (95, 95, 95), -1)

    res = process_uploaded_file("uncertain.png", _encode(sheet, ".png"))[0]
    assert res.answers["5"] == []
    assert "5" in res.uncertain_questions or "5" in res.blank_questions
    assert res.review_required is True


def test_standard_template_rotations_skew_and_high_res():
    expected = {i: ["A", "B", "C", "D"][(i - 1) % 4] for i in range(1, 21)}
    base = render_omr_sheet(roll_number="5073", subject_code="CSC04", answers=expected)

    for rot in (cv2.ROTATE_90_CLOCKWISE, cv2.ROTATE_180, cv2.ROTATE_90_COUNTERCLOCKWISE):
        res = process_uploaded_file("rot.png", _encode(cv2.rotate(base, rot), ".png"))[0]
        assert res.status == "success", res.issues
        assert res.roll_number == "5073"
        assert res.subject_code == "CSC04"
        assert res.answers == {str(k): [v] for k, v in expected.items()}

    hi_res = cv2.resize(base, (3500, 4500), interpolation=cv2.INTER_CUBIC)
    res_hi = process_uploaded_file("hi.jpg", _encode(hi_res, ".jpg", [cv2.IMWRITE_JPEG_QUALITY, 80]))[0]
    assert res_hi.status == "success", res_hi.issues
    assert res_hi.roll_number == "5073"
    assert res_hi.subject_code == "CSC04"


def test_generic_layout_without_fiducials_same_structure():
    answers: dict[int, str | list[str] | None] = {i: ["A", "B", "C", "D"][(i - 1) % 4] for i in range(1, 21)}
    answers[4] = ["A", "D"]
    answers[15] = None

    # No corner fiducials at all -> forces generic_layout detector
    sheet = render_omr_sheet(
        roll_number="4207",
        subject_code="MAT01",
        answers=answers,
        include_fiducials=False,
    )
    res = process_uploaded_file("no_fiducials.png", _encode(sheet, ".png"))[0]

    assert res.extraction_mode == "generic_layout"
    assert res.roll_number == "4207", f"Issues: {res.issues}"
    assert res.subject_code == "MAT01", f"Issues: {res.issues}"
    assert res.answers["1"] == ["A"]
    assert res.answers["4"] == ["A", "D"]
    assert res.answers["15"] == []
    assert res.answers["20"] == ["D"]
    assert "4" in res.multiple_marked_questions
    assert "15" in res.blank_questions


def test_generic_custom_6digit_roll_4digit_subject_and_multi_answers():
    expected: dict[int, list[str]] = {
        1: ["A"],
        2: ["B", "D"],  # multiple marked
        3: ["C"],
        4: [],  # blank
        5: ["D"],
        6: ["A", "B", "C"],  # 3 marked
        7: ["B"],
        8: ["C"],
        9: ["A"],
        10: ["D"],
    }
    img = _build_custom_numeric_sheet(roll="202641", subj="1042", answers=expected, num_questions=10, num_options=4)
    res = process_uploaded_file("custom.jpg", _encode(img, ".jpg", [cv2.IMWRITE_JPEG_QUALITY, 85]))[0]

    assert res.extraction_mode == "generic_layout"
    assert res.roll_number == "202641", f"Issues: {res.issues}"
    assert res.subject_code == "1042", f"Issues: {res.issues}"
    assert res.answers == {str(k): v for k, v in expected.items()}
    assert set(res.multiple_marked_questions) == {"2", "6"}
    assert res.blank_questions == ["4"]


def test_generic_5option_letters_inside_bubbles_and_tilted():
    expected: dict[int, list[str]] = {
        1: ["A"],
        2: ["E"],
        3: ["A", "E"],
        4: ["C"],
        5: [],
        6: ["B"],
        7: ["D"],
        8: ["B", "C"],
        9: ["A"],
        10: ["E"],
        11: ["D"],
        12: ["C"],
        13: ["B"],
        14: ["A", "D"],
        15: ["E"],
    }
    img = _build_custom_numeric_sheet(
        roll="9876", subj="305", answers=expected, num_questions=15, num_options=5, letters_inside=True
    )
    # Apply 5-degree tilt
    h, w = img.shape[:2]
    mat = cv2.getRotationMatrix2D((w / 2.0, h / 2.0), 5.0, 1.0)
    tilted = cv2.warpAffine(img, mat, (w, h), borderValue=(255, 255, 255))

    res = process_uploaded_file("tilted_5opt.webp", _encode(tilted, ".webp"))[0]

    assert res.extraction_mode == "generic_layout"
    assert res.roll_number == "9876", f"Issues: {res.issues}"
    assert res.subject_code == "305", f"Issues: {res.issues}"
    assert res.answers == {str(k): v for k, v in expected.items()}


def test_generic_answer_only_sheet():
    img = np.full((900, 700, 3), 255, dtype=np.uint8)
    expected: dict[int, list[str]] = {
        1: ["A"],
        2: ["B", "C"],
        3: [],
        4: ["D"],
        5: ["A", "D"],
        6: ["C"],
        7: ["B"],
        8: ["A"],
    }
    for q in range(1, 9):
        cy = 120 + (q - 1) * 85
        for idx, opt in enumerate(("A", "B", "C", "D")):
            cx = 200 + idx * 95
            cv2.circle(img, (cx, cy), 18, (40, 40, 40), 2, cv2.LINE_AA)
            if opt in expected[q]:
                cv2.circle(img, (cx, cy), 16, (20, 20, 20), -1)

    res = process_uploaded_file("answers_only.bmp", _encode(img, ".bmp"))[0]
    assert res.extraction_mode == "generic_layout"
    assert res.roll_number is None
    assert res.subject_code is None
    assert res.answers == {str(k): v for k, v in expected.items()}
    assert set(res.multiple_marked_questions) == {"2", "5"}
    assert res.blank_questions == ["3"]


def test_multiple_image_formats_extensionless_and_pdf():
    answers = {i: "B" for i in range(1, 21)}
    sheet = render_omr_sheet(roll_number="1234", subject_code="PHY02", answers=answers)

    for ext, name in [(".png", "a.png"), (".jpg", "b.jpg"), (".webp", "c.webp"), (".bmp", "d.bmp"), (".tiff", "e.tiff")]:
        res = process_uploaded_file(name, _encode(sheet, ext))[0]
        assert res.status == "success", f"{name}: {res.issues}"
        assert res.roll_number == "1234"
        assert res.subject_code == "PHY02"

    # Extensionless upload detected via PNG magic bytes
    res_no_ext = process_uploaded_file("scan_no_ext", _encode(sheet, ".png"))[0]
    assert res_no_ext.status == "success"
    assert res_no_ext.roll_number == "1234"

    # Multi-page PDF containing 1 standard sheet + 1 custom layout sheet
    custom = _build_custom_numeric_sheet(roll="5501", subj="22", answers={1: ["A", "C"], 2: ["D"]}, num_questions=6)
    doc = pymupdf.open()
    for page_img in (sheet, custom):
        page = doc.new_page(width=page_img.shape[1] * 0.5, height=page_img.shape[0] * 0.5)
        page.insert_image(page.rect, stream=_encode(page_img, ".jpg", [cv2.IMWRITE_JPEG_QUALITY, 92]))
    pdf_bytes = doc.tobytes(deflate=True)
    doc.close()

    pdf_results = process_uploaded_file("mixed_pages.pdf", pdf_bytes)
    assert len(pdf_results) == 2
    assert pdf_results[0].roll_number == "1234"
    assert pdf_results[0].subject_code == "PHY02"
    assert pdf_results[1].roll_number == "5501"
    assert pdf_results[1].subject_code == "22"
    assert pdf_results[1].answers["1"] == ["A", "C"]
    assert pdf_results[1].answers["2"] == ["D"]


def test_fastapi_omr_endpoint_auth_and_mixed_batch():
    sheet = render_omr_sheet(
        roll_number="1001",
        subject_code="MAT01",
        answers={i: ["A", "B"] if i == 2 else "A" for i in range(1, 21)},
    )
    png_bytes = _encode(sheet, ".png")

    # Requires Bearer token
    unauth = client.post("/omr/extract", files=[("files", ("s.png", png_bytes, "image/png"))])
    assert unauth.status_code == 401

    custom = _build_custom_numeric_sheet(roll="7788", subj="12", answers={1: ["C", "D"], 2: ["A"]}, num_questions=5)
    resp = client.post(
        "/omr/extract",
        headers=_auth_headers(),
        files=[
            ("files", ("std.png", png_bytes, "image/png")),
            ("files", ("custom.jpg", _encode(custom, ".jpg"), "image/jpeg")),
            ("files", ("corrupt.png", b"not-an-image", "image/png")),
        ],
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "partial"
    assert len(body["results"]) == 3

    r0, r1, r2 = body["results"]
    assert r0["roll_number"] == "1001"
    assert r0["subject_code"] == "MAT01"
    assert r0["answers"]["2"] == ["A", "B"]
    assert r0["multiple_marked_questions"] == ["2"]

    assert r1["extraction_mode"] == "generic_layout"
    assert r1["roll_number"] == "7788"
    assert r1["subject_code"] == "12"
    assert r1["answers"]["1"] == ["C", "D"]

    assert r2["status"] == "error"
