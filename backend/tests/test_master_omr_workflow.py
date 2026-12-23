"""End-to-end tests for the Master OMR Answer Key workflow using real OpenCV-rendered sheets."""

import os
import tempfile

import cv2
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

import app.models  # noqa: F401
from app.core.security import create_access_token, hash_password
from app.database import Base, get_db
from app.main import app
from app.models.academics import SchoolClass, StudentProfile, Subject, TeacherAssignment
from app.models.auth.authmodel import User
from app.services.omr.template import render_omr_sheet


def _encode_png(img) -> bytes:
    ok, buf = cv2.imencode(".png", img)
    assert ok
    return buf.tobytes()


def _headers(user_id: int) -> dict[str, str]:
    token = create_access_token({"sub": str(user_id)})
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture()
def test_env():
    fd, db_path = tempfile.mkstemp(suffix=".db")
    os.close(fd)
    engine = create_engine(f"sqlite:///{db_path}", connect_args={"check_same_thread": False})
    TestingSession = sessionmaker(bind=engine)
    Base.metadata.create_all(bind=engine)

    def _override_get_db():
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = _override_get_db

    # Seed isolated test users, class, subject, assignment, and students
    db = TestingSession()
    pw = hash_password("password123")
    admin = User(username="admin_u", email="admin@t.edu", role="admin", hashed_password=pw, is_active=True)
    teacher = User(username="teacher_u", email="teacher@t.edu", role="teacher", hashed_password=pw, is_active=True)
    other_teacher = User(username="other_t", email="other@t.edu", role="teacher", hashed_password=pw, is_active=True)
    student_u1 = User(username="stu1", email="s1@t.edu", role="student", hashed_password=pw, is_active=True)
    student_u2 = User(username="stu2", email="s2@t.edu", role="student", hashed_password=pw, is_active=True)
    db.add_all([admin, teacher, other_teacher, student_u1, student_u2])
    db.flush()

    cls = SchoolClass(name="Grade 10", section="A", academic_year="2026-27")
    subj_mat = Subject(name="Mathematics", code="MAT01")
    subj_phy = Subject(name="Physics", code="PHY02")
    db.add_all([cls, subj_mat, subj_phy])
    db.flush()

    db.add(TeacherAssignment(teacher_id=teacher.id, class_id=cls.id, subject_id=subj_mat.id))
    db.add_all([
        StudentProfile(user_id=student_u1.id, class_id=cls.id, roll_number="1001"),
        StudentProfile(user_id=student_u2.id, class_id=cls.id, roll_number="1002"),
    ])
    db.commit()

    ids = {
        "admin": admin.id,
        "teacher": teacher.id,
        "other_teacher": other_teacher.id,
        "student": student_u1.id,
        "class_id": cls.id,
        "mat_id": subj_mat.id,
        "phy_id": subj_phy.id,
    }
    db.close()

    client = TestClient(app)
    try:
        yield client, ids
    finally:
        app.dependency_overrides.pop(get_db, None)
        engine.dispose()
        if os.path.exists(db_path):
            os.remove(db_path)


def test_complete_master_omr_workflow_and_validations(test_env):
    client, ids = test_env
    t_hdr = _headers(ids["teacher"])
    other_t_hdr = _headers(ids["other_teacher"])
    stu_hdr = _headers(ids["student"])

    # 1. RBAC: unassigned teacher and student cannot create an exam
    payload = {
        "class_id": ids["class_id"],
        "subject_id": ids["mat_id"],
        "subject_code": "MAT01",
        "name": "Midterm Math",
        "total_questions": 20,
        "marks_per_correct": 2.0,
        "negative_marks": 0.5,
    }
    assert client.post("/exams", json=payload, headers=stu_hdr).status_code == 403
    assert client.post("/exams", json=payload, headers=other_t_hdr).status_code == 403

    # Mismatched subject code on creation blocked
    bad_code_payload = {**payload, "subject_code": "PHY02"}
    assert client.post("/exams", json=bad_code_payload, headers=t_hdr).status_code == 400

    # Assigned teacher creates exam
    r_exam = client.post("/exams", json=payload, headers=t_hdr)
    assert r_exam.status_code == 201, r_exam.text
    exam = r_exam.json()
    exam_id = exam["id"]
    assert exam["max_marks"] == 40.0
    assert exam["has_verified_master_key"] is False

    # 2. Uploading student sheets BEFORE master key verification is blocked
    stu1_answers = {i: "A" for i in range(1, 21)}
    stu1_img = _encode_png(render_omr_sheet(roll_number="1001", subject_code="MAT01", answers=stu1_answers))
    r_early = client.post(
        f"/exams/{exam_id}/submissions/upload",
        headers=t_hdr,
        files=[("files", ("stu1.png", stu1_img, "image/png"))],
    )
    assert r_early.status_code == 400
    assert "master" in r_early.json()["detail"].lower()

    # 3. Master sheet with WRONG subject code -> flagged & confirmation blocked
    base_key = {i: ["A", "B", "C", "D"][(i - 1) % 4] for i in range(1, 21)}
    wrong_subj_master = _encode_png(
        render_omr_sheet(roll_number="0000", subject_code="PHY02", answers=base_key)
    )
    r_bad_master = client.post(
        f"/exams/{exam_id}/master-key/upload",
        headers=t_hdr,
        files=[("file", ("wrong_master.png", wrong_subj_master, "image/png"))],
    )
    assert r_bad_master.status_code == 201, r_bad_master.text
    bad_m = r_bad_master.json()
    assert bad_m["subject_code_matches"] is False
    assert bad_m["master_marker_roll"] == "0000"  # tracked separately as ignored metadata
    assert bad_m["can_auto_confirm"] is False

    r_bad_confirm = client.post(
        f"/exams/{exam_id}/master-key/{bad_m['id']}/confirm",
        headers=t_hdr,
        json={"verified_answers": {str(k): v for k, v in base_key.items()}, "confirm_replace": False},
    )
    assert r_bad_confirm.status_code == 400

    # 4. Master sheet with matching code, but Q3 multiple-marked & Q5 blank -> flagged for correction
    flagged_master_answers: dict[int, str | list[str] | None] = dict(base_key)
    flagged_master_answers[3] = ["A", "C"]
    flagged_master_answers[5] = None
    master_v1_bytes = _encode_png(
        render_omr_sheet(roll_number="9999", subject_code="MAT01", answers=flagged_master_answers)
    )
    r_m1 = client.post(
        f"/exams/{exam_id}/master-key/upload",
        headers=t_hdr,
        files=[("file", ("master_v1.png", master_v1_bytes, "image/png"))],
    )
    assert r_m1.status_code == 201, r_m1.text
    m1 = r_m1.json()
    assert m1["subject_code_matches"] is True
    assert m1["master_marker_roll"] == "9999"
    assert m1["multiple_marked_questions"] == ["3"]
    assert m1["blank_questions"] == ["5"]
    assert m1["can_auto_confirm"] is False

    # Image endpoint serves authenticated master sheet PNG
    assert client.get(f"/exams/{exam_id}/master-key/{m1['id']}/image", headers=t_hdr).status_code == 200
    assert client.get(f"/exams/{exam_id}/master-key/{m1['id']}/image", headers=other_t_hdr).status_code == 403

    # Attempting to confirm with blank Q5 still fails
    incomplete = {str(k): v for k, v in base_key.items()}
    incomplete["5"] = ""
    assert (
        client.post(
            f"/exams/{exam_id}/master-key/{m1['id']}/confirm",
            headers=t_hdr,
            json={"verified_answers": incomplete},
        ).status_code
        == 400
    )

    # 5. Teacher corrects Q3=C, Q5=A and confirms master key v1
    verified_v1 = {str(k): v for k, v in base_key.items()}
    r_conf1 = client.post(
        f"/exams/{exam_id}/master-key/{m1['id']}/confirm",
        headers=t_hdr,
        json={"verified_answers": verified_v1},
    )
    assert r_conf1.status_code == 200, r_conf1.text
    assert r_conf1.json()["is_active"] is True
    assert r_conf1.json()["status"] == "verified"

    # 6. Bulk upload student sheets:
    #    - stu1 (1001, MAT01): Q1-Q18 match v1, Q19 wrong (A instead of C), Q20 blank
    #      => 18 correct (+36), 1 incorrect (-0.5), 1 unanswered (0) = 35.5 / 40.0
    #    - stu2 (1002, MAT01): Q4 multiple marked [B, C], rest match v1
    #      => 19 correct (+38), 1 incorrect/multi (0 marks), 0 unanswered = 38.0 / 40.0, needs_review
    #    - wrong_subj (1003, PHY02): subject code mismatch -> STOPPED (rejected, 0 marks)
    #    - master_v1_bytes re-uploaded as student sheet -> rejected
    stu1_map: dict[int, str | list[str] | None] = dict(base_key)
    stu1_map[19] = "A"  # master is C -> wrong
    stu1_map[20] = None  # blank
    stu1_bytes = _encode_png(render_omr_sheet(roll_number="1001", subject_code="MAT01", answers=stu1_map))

    stu2_map: dict[int, str | list[str] | None] = dict(base_key)
    stu2_map[4] = ["B", "C"]  # multiple marked
    stu2_bytes = _encode_png(render_omr_sheet(roll_number="1002", subject_code="MAT01", answers=stu2_map))

    wrong_stu_bytes = _encode_png(render_omr_sheet(roll_number="1003", subject_code="PHY02", answers=base_key))

    r_batch = client.post(
        f"/exams/{exam_id}/submissions/upload",
        headers=t_hdr,
        files=[
            ("files", ("stu1.png", stu1_bytes, "image/png")),
            ("files", ("stu2.png", stu2_bytes, "image/png")),
            ("files", ("wrong_subj.png", wrong_stu_bytes, "image/png")),
            ("files", ("master_v1.png", master_v1_bytes, "image/png")),
        ],
    )
    assert r_batch.status_code == 200, r_batch.text
    batch = r_batch.json()
    assert batch["processed_sheets"] == 2
    assert batch["failed_sheets"] == 2
    outcomes = {i["filename"]: i for i in batch["items"]}
    assert outcomes["stu1.png"]["outcome"] == "evaluated"
    assert outcomes["stu2.png"]["outcome"] == "needs_review"
    assert outcomes["wrong_subj.png"]["evaluation_stopped"] is True
    assert outcomes["master_v1.png"]["evaluation_stopped"] is True

    # Check results payload (including master roll '9999' NEVER appearing in student submissions!)
    r_res = client.get(f"/exams/{exam_id}/results", headers=t_hdr)
    assert r_res.status_code == 200
    subs = r_res.json()["submissions"]
    rolls = {s["roll_number"] for s in subs}
    assert "9999" not in rolls
    assert "0000" not in rolls

    by_roll = {s["roll_number"]: s for s in subs}
    s1 = by_roll["1001"]
    assert s1["correct_count"] == 18
    assert s1["incorrect_count"] == 1
    assert s1["unanswered_count"] == 1
    assert s1["marks_obtained"] == 35.5
    assert s1["max_marks"] == 40.0
    s1_ans = {a["question_number"]: a for a in s1["answers"]}
    assert s1_ans[1]["result_symbol"] == "✓"
    assert s1_ans[19]["result_symbol"] == "✕"
    assert s1_ans[20]["result_symbol"] == "—"

    s2 = by_roll["1002"]
    assert s2["status"] == "needs_review"
    assert s2["correct_count"] == 19
    assert s2["incorrect_count"] == 1
    assert s2["marks_obtained"] == 38.0
    s2_ans = {a["question_number"]: a for a in s2["answers"]}
    assert s2_ans[4]["detected_status"] == "multiple_marked"
    assert s2_ans[4]["result_symbol"] == "✕"

    s3 = by_roll["1003"]
    assert s3["status"] == "rejected"
    assert s3["evaluation_stopped"] is True
    assert s3["marks_obtained"] == 0.0
    assert s3["answers"] == []

    # 7. Upload updated master key v2 where Q19 is now A (making stu1 get Q19 right!)
    v2_key = dict(base_key)
    v2_key[19] = "A"
    master_v2_bytes = _encode_png(render_omr_sheet(roll_number="8888", subject_code="MAT01", answers=v2_key))
    r_m2 = client.post(
        f"/exams/{exam_id}/master-key/upload",
        headers=t_hdr,
        files=[("file", ("master_v2.png", master_v2_bytes, "image/png"))],
    )
    assert r_m2.status_code == 201
    m2 = r_m2.json()
    assert m2["has_existing_active_key"] is True
    assert m2["existing_active_version"] == m1["version"]

    # Attempting to replace WITHOUT confirmation -> 409 Conflict!
    r_no_confirm = client.post(
        f"/exams/{exam_id}/master-key/{m2['id']}/confirm",
        headers=t_hdr,
        json={"verified_answers": {str(k): v for k, v in v2_key.items()}, "confirm_replace": False},
    )
    assert r_no_confirm.status_code == 409

    # Replace WITH confirmation & reason -> preserves v1 history & re-evaluates!
    r_rep = client.post(
        f"/exams/{exam_id}/master-key/{m2['id']}/confirm",
        headers=t_hdr,
        json={
            "verified_answers": {str(k): v for k, v in v2_key.items()},
            "confirm_replace": True,
            "update_reason": "Updated Q19 after question paper review",
        },
    )
    assert r_rep.status_code == 200, r_rep.text

    # Check updated stu1 score (now 19 correct, 0 incorrect, 1 unanswered = 38.0/40.0)
    r_res2 = client.get(f"/exams/{exam_id}/results", headers=t_hdr)
    by_roll2 = {s["roll_number"]: s for s in r_res2.json()["submissions"]}
    assert by_roll2["1001"]["correct_count"] == 19
    assert by_roll2["1001"]["incorrect_count"] == 0
    assert by_roll2["1001"]["marks_obtained"] == 38.0
    # stu2 had Q19 = C (previously right, now wrong => 18 correct, 2 incorrect, -0.5 => 35.5)
    assert by_roll2["1002"]["correct_count"] == 18
    assert by_roll2["1002"]["marks_obtained"] == 35.5

    # Check evaluation history preserves the previous v1 evaluation snapshot!
    r_hist = client.get(f"/exams/{exam_id}/evaluation-history", headers=t_hdr)
    assert r_hist.status_code == 200
    hist = r_hist.json()
    assert len(hist) == 1
    assert hist[0]["master_key_version"] == m1["version"]
    snap_by_roll = {s["roll_number"]: s for s in hist[0]["snapshot"]}
    assert snap_by_roll["1001"]["marks_obtained"] == 35.5
    assert snap_by_roll["1002"]["marks_obtained"] == 38.0
