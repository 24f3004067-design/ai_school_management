"""Idempotently seed 10 demo exams and real OpenCV-rendered Master OMR Answer Keys.

Run from backend/:
    .\\venv\\Scripts\\python.exe -m scripts.seed_demo_master_keys
"""

from datetime import datetime, timezone
from decimal import Decimal
import hashlib
from pathlib import Path

import cv2

from app.database import Base, SessionLocal, engine
import app.models  # noqa: F401
from app.models.academics import SchoolClass, Subject, TeacherAssignment
from app.models.auth.authmodel import User
from app.models.exam_omr import Exam, ExamQuestion, MasterAnswerKey
from app.services.omr.template import render_omr_sheet

OUTPUT_DIR = Path(__file__).resolve().parent.parent / "demo_omr_sheets"

DEMO_MASTER_SPECS = [
    {
        "class": ("Grade 10", "A", "2026-27"),
        "subject_name": "Mathematics",
        "subject_code": "MAT01",
        "exam_name": "Math Unit Test 1",
        "marks_per_correct": Decimal("2.00"),
        "negative_marks": Decimal("0.50"),
        "answers": {i: ["A", "B", "C", "D"][(i - 1) % 4] for i in range(1, 21)},
        "verified": True,
    },
    {
        "class": ("Grade 10", "A", "2026-27"),
        "subject_name": "Physics",
        "subject_code": "PHY02",
        "exam_name": "Physics Motion Quiz",
        "marks_per_correct": Decimal("1.00"),
        "negative_marks": Decimal("0.25"),
        "answers": {i: ["B", "C", "D", "A"][(i - 1) % 4] for i in range(1, 21)},
        "verified": True,
    },
    {
        "class": ("Grade 10", "A", "2026-27"),
        "subject_name": "Chemistry",
        "subject_code": "CHE03",
        "exam_name": "Chemistry Acids & Bases",
        "marks_per_correct": Decimal("1.00"),
        "negative_marks": Decimal("0.00"),
        "answers": {i: ["C", "A", "D", "B"][(i - 1) % 4] for i in range(1, 21)},
        "verified": True,
    },
    {
        "class": ("Grade 10", "A", "2026-27"),
        "subject_name": "Biology",
        "subject_code": "BIO04",
        "exam_name": "Biology Cell Structure",
        "marks_per_correct": Decimal("1.00"),
        "negative_marks": Decimal("0.00"),
        "answers": {i: ["D", "B", "A", "C"][(i - 1) % 4] for i in range(1, 21)},
        "verified": True,
    },
    {
        "class": ("Grade 10", "A", "2026-27"),
        "subject_name": "English",
        "subject_code": "ENG05",
        "exam_name": "English Grammar Assessment",
        "marks_per_correct": Decimal("1.00"),
        "negative_marks": Decimal("0.00"),
        "answers": {i: ["A", "C", "B", "D"][(i - 1) % 4] for i in range(1, 21)},
        "verified": True,
    },
    {
        "class": ("Grade 10", "B", "2026-27"),
        "subject_name": "Computer Science",
        "subject_code": "CSC06",
        "exam_name": "CS Python Fundamentals",
        "marks_per_correct": Decimal("2.00"),
        "negative_marks": Decimal("0.50"),
        "answers": {i: ["C", "D", "A", "B"][(i - 1) % 4] for i in range(1, 21)},
        "verified": True,
    },
    {
        "class": ("Grade 10", "B", "2026-27"),
        "subject_name": "History",
        "subject_code": "HIS07",
        "exam_name": "History Modern Era Test",
        "marks_per_correct": Decimal("1.00"),
        "negative_marks": Decimal("0.00"),
        "answers": {i: ["B", "A", "D", "C"][(i - 1) % 4] for i in range(1, 21)},
        "verified": True,
    },
    {
        "class": ("Grade 10", "B", "2026-27"),
        "subject_name": "Geography",
        "subject_code": "GEO08",
        "exam_name": "Geography Climate Quiz",
        "marks_per_correct": Decimal("1.00"),
        "negative_marks": Decimal("0.25"),
        "answers": {i: ["D", "C", "B", "A"][(i - 1) % 4] for i in range(1, 21)},
        "verified": True,
    },
    {
        "class": ("Grade 10", "B", "2026-27"),
        "subject_name": "Economics",
        "subject_code": "ECO09",
        "exam_name": "Economics Demand & Supply",
        "marks_per_correct": Decimal("1.00"),
        "negative_marks": Decimal("0.00"),
        # Pending review demo: Q5 intentionally blank to demonstrate flagging
        "answers": {
            i: (None if i == 5 else ["A", "D", "C", "B"][(i - 1) % 4]) for i in range(1, 21)
        },
        "verified": False,
    },
    {
        "class": ("Grade 10", "B", "2026-27"),
        "subject_name": "Civic Studies",
        "subject_code": "CIV10",
        "exam_name": "Civics Constitution Test",
        "marks_per_correct": Decimal("1.00"),
        "negative_marks": Decimal("0.00"),
        # Pending review demo: Q3 multiple-marked & Q12 blank
        "answers": {
            i: (["A", "C"] if i == 3 else (None if i == 12 else ["B", "D", "A", "C"][(i - 1) % 4]))
            for i in range(1, 21)
        },
        "verified": False,
    },
]


def _encode_png(image_bgr) -> bytes:
    ok, buf = cv2.imencode(".png", image_bgr)
    if not ok:
        raise RuntimeError("Failed to encode demo master OMR PNG")
    return buf.tobytes()


def seed() -> None:
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    Base.metadata.create_all(bind=engine)

    db = SessionLocal()
    try:
        admin = db.query(User).filter(User.email == "admin@school.edu").first()
        teacher = db.query(User).filter(User.email == "teacher@school.edu").first()
        if not admin or not teacher:
            raise RuntimeError(
                "Demo admin/teacher accounts not found. Run 'python -m scripts.seed_demo_users' first."
            )

        now = datetime.now(timezone.utc)

        for idx, spec in enumerate(DEMO_MASTER_SPECS, start=1):
            cls_name, sec, year = spec["class"]
            sc = (
                db.query(SchoolClass)
                .filter(
                    SchoolClass.name == cls_name,
                    SchoolClass.section == sec,
                    SchoolClass.academic_year == year,
                )
                .first()
            )
            if not sc:
                sc = SchoolClass(name=cls_name, section=sec, academic_year=year)
                db.add(sc)
                db.flush()

            subj = db.query(Subject).filter(Subject.code == spec["subject_code"]).first()
            if not subj:
                subj = Subject(name=spec["subject_name"], code=spec["subject_code"])
                db.add(subj)
                db.flush()

            assigned = (
                db.query(TeacherAssignment)
                .filter(
                    TeacherAssignment.teacher_id == teacher.id,
                    TeacherAssignment.class_id == sc.id,
                    TeacherAssignment.subject_id == subj.id,
                )
                .first()
            )
            if not assigned:
                db.add(TeacherAssignment(teacher_id=teacher.id, class_id=sc.id, subject_id=subj.id))
                db.flush()

            exam = (
                db.query(Exam)
                .filter(
                    Exam.class_id == sc.id,
                    Exam.subject_id == subj.id,
                    Exam.name == spec["exam_name"],
                )
                .first()
            )
            total_q = 20
            max_marks = (Decimal(total_q) * spec["marks_per_correct"]).quantize(Decimal("0.01"))
            if not exam:
                exam = Exam(
                    class_id=sc.id,
                    subject_id=subj.id,
                    created_by=teacher.id,
                    name=spec["exam_name"],
                    total_questions=total_q,
                    marks_per_correct=spec["marks_per_correct"],
                    negative_marks=spec["negative_marks"],
                    max_marks=max_marks,
                    status="key_ready" if spec["verified"] else "draft",
                )
                db.add(exam)
                db.flush()

            # Always write the rendered PNG to backend/demo_omr_sheets/ for easy local inspection/upload
            filename = f"{idx:02d}_{spec['subject_code']}_master_key.png"
            sheet_img = render_omr_sheet(
                roll_number="0000",
                subject_code=spec["subject_code"],
                answers=spec["answers"],
            )
            png_bytes = _encode_png(sheet_img)
            (OUTPUT_DIR / filename).write_bytes(png_bytes)

            existing_key = (
                db.query(MasterAnswerKey)
                .filter(MasterAnswerKey.exam_id == exam.id, MasterAnswerKey.version == 1)
                .first()
            )
            if existing_key:
                print(f"SKIP {spec['subject_code']} - {spec['exam_name']} (master key v1 already exists)")
                continue

            detected_answers: dict[str, list[str]] = {}
            blank_q: list[str] = []
            multi_q: list[str] = []
            issues: list[str] = [
                "Master sheet roll-grid mark '0000' was detected and will be ignored (never treated as a student roll number)."
            ]
            verified_answers: dict[str, str] | None = {} if spec["verified"] else None

            for q_num in range(1, total_q + 1):
                q_key = str(q_num)
                raw = spec["answers"][q_num]
                if raw is None:
                    detected_answers[q_key] = []
                    blank_q.append(q_key)
                    issues.append(f"Question {q_num}: blank on master sheet — select the correct option.")
                elif isinstance(raw, list):
                    detected_answers[q_key] = list(raw)
                    multi_q.append(q_key)
                    issues.append(
                        f"Question {q_num}: multiple options marked ({', '.join(raw)}) on master sheet — select one correct option."
                    )
                else:
                    detected_answers[q_key] = [raw]
                    if verified_answers is not None:
                        verified_answers[q_key] = raw

            master_key = MasterAnswerKey(
                exam_id=exam.id,
                version=1,
                status="verified" if spec["verified"] else "pending_review",
                is_active=bool(spec["verified"]),
                filename=filename,
                file_sha256=hashlib.sha256(png_bytes).hexdigest(),
                extraction_mode="standard_template",
                detected_subject_code=spec["subject_code"],
                master_marker_roll="0000",
                rotation_applied=0,
                detected_answers=detected_answers,
                verified_answers=verified_answers,
                issues=issues,
                blank_questions=blank_q,
                multiple_marked_questions=multi_q,
                uncertain_questions=[],
                original_image=png_bytes,
                uploaded_by=teacher.id,
                verified_by=teacher.id if spec["verified"] else None,
                verified_at=now if spec["verified"] else None,
                update_reason="Seeded demo master key" if spec["verified"] else None,
            )
            db.add(master_key)

            if spec["verified"] and verified_answers is not None:
                db.query(ExamQuestion).filter(ExamQuestion.exam_id == exam.id).delete()
                for q_num in range(1, total_q + 1):
                    db.add(
                        ExamQuestion(
                            exam_id=exam.id,
                            question_number=q_num,
                            correct_option=verified_answers[str(q_num)],
                            marks=spec["marks_per_correct"],
                        )
                    )

            db.commit()
            state = "verified" if spec["verified"] else "pending_review"
            print(f"CREATED [{idx:02d}/10] {spec['subject_code']} - {spec['exam_name']} ({state}) -> {filename}")

        print(f"\nDemo master OMR sheets saved in: {OUTPUT_DIR}")
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


if __name__ == "__main__":
    seed()
