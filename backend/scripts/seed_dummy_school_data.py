"""Idempotently seed 1 admin, 3 teachers, and 20 students (roll_number = 4-digit user.id).

Also generates 3 sample student OMR PNG sheets for Grade 10 - A (MAT01) in
backend/demo_student_omr_sheets/ so you can upload and test evaluation right away.

Run from backend/:
    .\\venv\\Scripts\\python.exe -m scripts.seed_dummy_school_data
"""

from pathlib import Path

import cv2

from app.core.security import hash_password
from app.database import Base, SessionLocal, engine
import app.models  # noqa: F401
from app.models.academics import SchoolClass, StudentProfile, Subject, TeacherAssignment
from app.models.auth.authmodel import User
from app.services.omr.template import render_omr_sheet

SAMPLE_STUDENT_DIR = Path(__file__).resolve().parent.parent / "demo_student_omr_sheets"

ADMIN_SPEC = ("demo_admin", "admin@school.edu", "admin1234", "admin")

TEACHER_SPECS = [
    ("demo_teacher", "teacher@school.edu", "teacher1234", "teacher"),
    ("teacher_science", "teacher2@school.edu", "teacher1234", "teacher"),
    ("teacher_humanities", "teacher3@school.edu", "teacher1234", "teacher"),
]

# 20 dummy students (10 in Grade 10-A, 10 in Grade 10-B)
STUDENT_NAMES = [
    "aarav_sharma",
    "diya_patel",
    "rohan_kumar",
    "ananya_singh",
    "karthik_rajan",
    "meera_nair",
    "vikram_reddy",
    "priya_verma",
    "arjun_mehta",
    "sneha_iyer",
    "siddharth_rao",
    "kavya_menon",
    "aditya_joshi",
    "ishita_das",
    "rahul_gupta",
    "nisha_kapoor",
    "pranav_bose",
    "tanvi_desai",
    "nikhil_jain",
    "pooja_kulkarni",
]


def _get_or_create_user(db, username: str, email: str, password: str, role: str) -> tuple[User, bool]:
    existing = db.query(User).filter(User.email == email).first()
    if existing:
        return existing, False
    # Ensure username uniqueness if colliding with any prior manual account
    final_username = username
    if db.query(User).filter(User.username == final_username).first():
        final_username = f"{username}_{email.split('@')[0]}"
    user = User(
        username=final_username,
        email=email,
        role=role,
        hashed_password=hash_password(password),
        is_active=True,
    )
    db.add(user)
    db.flush()
    return user, True


def _get_or_create_class(db, name: str, section: str, year: str) -> SchoolClass:
    sc = (
        db.query(SchoolClass)
        .filter(
            SchoolClass.name == name,
            SchoolClass.section == section,
            SchoolClass.academic_year == year,
        )
        .first()
    )
    if not sc:
        sc = SchoolClass(name=name, section=section, academic_year=year)
        db.add(sc)
        db.flush()
    return sc


def _assign_if_missing(db, teacher_id: int, class_id: int, subject_id: int) -> None:
    exists = (
        db.query(TeacherAssignment)
        .filter(
            TeacherAssignment.teacher_id == teacher_id,
            TeacherAssignment.class_id == class_id,
            TeacherAssignment.subject_id == subject_id,
        )
        .first()
    )
    if not exists:
        db.add(TeacherAssignment(teacher_id=teacher_id, class_id=class_id, subject_id=subject_id))
        db.flush()


def seed() -> None:
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        # 1. Admin
        admin, created = _get_or_create_user(db, *ADMIN_SPEC)
        print(f"{'CREATED' if created else 'SKIP   '} admin   id={admin.id} email={admin.email}")

        # 2. 3 Teachers
        teachers: list[User] = []
        for spec in TEACHER_SPECS:
            t_user, created = _get_or_create_user(db, *spec)
            teachers.append(t_user)
            print(f"{'CREATED' if created else 'SKIP   '} teacher id={t_user.id} email={t_user.email}")

        # Ensure classes exist
        class_a = _get_or_create_class(db, "Grade 10", "A", "2026-27")
        class_b = _get_or_create_class(db, "Grade 10", "B", "2026-27")

        # Assign teacher2 to science subjects in Class A, teacher3 to humanities/CS in Class B (if subjects exist)
        subjects_by_code = {s.code: s for s in db.query(Subject).all()}
        for code in ("MAT01", "PHY02", "CHE03", "BIO04", "ENG05"):
            if code in subjects_by_code:
                _assign_if_missing(db, teachers[1].id, class_a.id, subjects_by_code[code].id)
        for code in ("CSC06", "HIS07", "GEO08", "ECO09", "CIV10"):
            if code in subjects_by_code:
                _assign_if_missing(db, teachers[2].id, class_b.id, subjects_by_code[code].id)

        # 3. 20 Students with roll_number = 4-digit zero-padded user.id (matches 4-digit OMR grid)
        seeded_students: list[tuple[User, str, SchoolClass]] = []
        for idx, uname in enumerate(STUDENT_NAMES, start=1):
            email = f"student{idx:02d}@school.edu"
            s_user, created = _get_or_create_user(db, uname, email, "student1234", "student")
            roll_number = f"{s_user.id:04d}"
            target_class = class_a if idx <= 10 else class_b

            profile = db.query(StudentProfile).filter(StudentProfile.user_id == s_user.id).first()
            if not profile:
                profile = StudentProfile(
                    user_id=s_user.id,
                    class_id=target_class.id,
                    roll_number=roll_number,
                )
                db.add(profile)
                db.flush()
                state = "CREATED" if created else "LINKED "
            else:
                roll_number = profile.roll_number
                state = "SKIP   "

            seeded_students.append((s_user, roll_number, target_class))
            print(
                f"{state} student id={s_user.id:<3} roll={roll_number} "
                f"class={target_class.name}-{target_class.section} email={email}"
            )

        db.commit()

        # Generate 3 ready-to-upload sample student OMR PNGs for MAT01 (Grade 10-A)
        SAMPLE_STUDENT_DIR.mkdir(parents=True, exist_ok=True)
        mat_key = {i: ["A", "B", "C", "D"][(i - 1) % 4] for i in range(1, 21)}

        sample_specs = [
            (seeded_students[0][1], "all_correct", mat_key),
            (
                seeded_students[1][1],
                "wrong_and_blank",
                {i: ("A" if i == 19 else (None if i == 20 else mat_key[i])) for i in range(1, 21)},
            ),
            (
                seeded_students[2][1],
                "multiple_marked",
                {i: (["A", "C"] if i == 4 else mat_key[i]) for i in range(1, 21)},
            ),
        ]
        for roll, tag, ans in sample_specs:
            sheet = render_omr_sheet(roll_number=roll, subject_code="MAT01", answers=ans)
            ok, buf = cv2.imencode(".png", sheet)
            if ok:
                out_path = SAMPLE_STUDENT_DIR / f"student_{roll}_MAT01_{tag}.png"
                out_path.write_bytes(buf.tobytes())
                print(f"SHEET   {out_path.name}")

        print(f"\nDone! Sample student OMR sheets saved in: {SAMPLE_STUDENT_DIR}")
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


if __name__ == "__main__":
    seed()
