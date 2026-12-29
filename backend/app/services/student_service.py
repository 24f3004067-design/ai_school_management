from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session, joinedload

from app.models.authmodel import User
from app.models.student import Student


def _serialize_student(student: Student) -> dict:
    return {
        "id": student.id,
        "user_id": student.user_id,
        "username": student.user.username if student.user else "",
        "email": student.user.email if student.user else "",
        "roll_number": student.roll_number,
        "class_name": student.class_name,
        "section": student.section,
        "created_at": student.created_at,
        "updated_at": student.updated_at,
    }


def _clean_text(value: str | None) -> str | None:
    if value is None:
        return None
    stripped = value.strip()
    return stripped or None


# Create student
def create_student(student_data, db: Session):
    user = db.query(User).filter(User.id == student_data.user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    if user.role != "student":
        raise HTTPException(
            status_code=400,
            detail="Only users with role 'student' can be added to students",
        )

    existing_user_link = (
        db.query(Student).filter(Student.user_id == student_data.user_id).first()
    )
    if existing_user_link:
        raise HTTPException(
            status_code=400,
            detail="This user already has a student record",
        )

    roll_number = student_data.roll_number.strip()
    class_name = student_data.class_name.strip()
    section = _clean_text(student_data.section)

    duplicate_roll = (
        db.query(Student)
        .filter(
            Student.class_name == class_name,
            Student.section == section,
            Student.roll_number == roll_number,
        )
        .first()
    )
    if duplicate_roll:
        raise HTTPException(
            status_code=400,
            detail="Roll number already exists in this class and section",
        )

    try:
        student = Student(
            user_id=student_data.user_id,
            roll_number=roll_number,
            class_name=class_name,
            section=section,
        )
        db.add(student)
        db.commit()
        db.refresh(student)
        # Load linked user details cleanly
        student = (
            db.query(Student)
            .options(joinedload(Student.user))
            .filter(Student.id == student.id)
            .first()
        )
        return _serialize_student(student)

    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=400,
            detail="Student record conflicts with an existing user or roll number",
        )
    except SQLAlchemyError:
        db.rollback()
        raise HTTPException(status_code=500, detail="Failed to create student")


# Get all students
def get_students(db: Session):
    try:
        rows = (
            db.query(Student)
            .options(joinedload(Student.user))
            .order_by(Student.id)
            .all()
        )
        return [_serialize_student(s) for s in rows]

    except SQLAlchemyError:
        raise HTTPException(status_code=500, detail="Failed to fetch students")


# Get users with role='student' not yet linked in the students table
def get_available_student_users(db: Session):
    try:
        linked_ids = select(Student.user_id)
        return (
            db.query(User)
            .filter(User.role == "student", User.id.not_in(linked_ids))
            .order_by(User.id)
            .all()
        )
    except SQLAlchemyError:
        raise HTTPException(
            status_code=500, detail="Failed to fetch available student users"
        )


def _get_student_model(student_id: int, db: Session) -> Student:
    student = (
        db.query(Student)
        .options(joinedload(Student.user))
        .filter(Student.id == student_id)
        .first()
    )
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    return student


# Get student by ID
def get_student(student_id: int, db: Session):
    try:
        return _serialize_student(_get_student_model(student_id, db))
    except HTTPException:
        raise
    except SQLAlchemyError:
        raise HTTPException(status_code=500, detail="Failed to fetch student")


# Update student
def update_student(student_id: int, student_data, db: Session):
    student = _get_student_model(student_id, db)

    updates = student_data.model_dump(exclude_unset=True)
    new_roll = (
        updates["roll_number"].strip()
        if "roll_number" in updates and updates["roll_number"] is not None
        else student.roll_number
    )
    new_class = (
        updates["class_name"].strip()
        if "class_name" in updates and updates["class_name"] is not None
        else student.class_name
    )
    new_section = (
        _clean_text(updates["section"])
        if "section" in updates
        else student.section
    )

    duplicate = (
        db.query(Student)
        .filter(
            Student.id != student.id,
            Student.class_name == new_class,
            Student.section == new_section,
            Student.roll_number == new_roll,
        )
        .first()
    )
    if duplicate:
        raise HTTPException(
            status_code=400,
            detail="Another student in this class and section already has that roll number",
        )

    try:
        student.roll_number = new_roll
        student.class_name = new_class
        student.section = new_section
        db.commit()
        db.refresh(student)
        student = _get_student_model(student.id, db)
        return _serialize_student(student)

    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=400,
            detail="Roll number already exists in this class and section",
        )
    except SQLAlchemyError:
        db.rollback()
        raise HTTPException(status_code=500, detail="Failed to update student")


# Delete student
def delete_student(student_id: int, db: Session):
    student = _get_student_model(student_id, db)

    try:
        db.delete(student)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=400,
            detail="Cannot delete student with linked submissions or exam results",
        )
    except SQLAlchemyError:
        db.rollback()
        raise HTTPException(status_code=500, detail="Failed to delete student")
