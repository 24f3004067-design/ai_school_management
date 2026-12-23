from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.deps import (
    get_current_user,
    is_admin,
    normalize_role,
    require_admin,
    require_teacher_or_admin,
)
from app.database import get_db
from app.models.academics import SchoolClass, StudentProfile, Subject, TeacherAssignment
from app.models.auth.authmodel import User
from app.schemas.examschema import (
    AssignedPairOut,
    ClassCreate,
    ClassOut,
    CurrentUserOut,
    StudentProfileCreate,
    StudentProfileOut,
    SubjectCreate,
    SubjectOut,
    TeacherAssignmentCreate,
    TeacherAssignmentOut,
)

router = APIRouter(prefix="/academics", tags=["Academics"])


@router.get("/me", response_model=CurrentUserOut)
def get_me(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    pairs: list[AssignedPairOut] = []
    if normalize_role(user.role) == "teacher":
        rows = (
            db.query(TeacherAssignment, SchoolClass, Subject)
            .join(SchoolClass, SchoolClass.id == TeacherAssignment.class_id)
            .join(Subject, Subject.id == TeacherAssignment.subject_id)
            .filter(TeacherAssignment.teacher_id == user.id)
            .all()
        )
        pairs = [
            AssignedPairOut(
                class_id=c.id,
                class_name=c.name,
                section=c.section,
                academic_year=c.academic_year,
                subject_id=s.id,
                subject_name=s.name,
                subject_code=s.code,
            )
            for _, c, s in rows
        ]
    return CurrentUserOut(
        id=user.id,
        username=user.username,
        email=user.email,
        role=normalize_role(user.role),
        assignments=pairs,
    )


@router.get("/classes", response_model=list[ClassOut])
def list_classes(user: User = Depends(require_teacher_or_admin), db: Session = Depends(get_db)):
    if is_admin(user):
        return db.query(SchoolClass).order_by(SchoolClass.name, SchoolClass.section).all()
    class_ids = [
        row.class_id
        for row in db.query(TeacherAssignment.class_id)
        .filter(TeacherAssignment.teacher_id == user.id)
        .distinct()
        .all()
    ]
    if not class_ids:
        return []
    return (
        db.query(SchoolClass)
        .filter(SchoolClass.id.in_(class_ids))
        .order_by(SchoolClass.name, SchoolClass.section)
        .all()
    )


@router.post("/classes", response_model=ClassOut, status_code=status.HTTP_201_CREATED)
def create_class(
    payload: ClassCreate,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    exists = (
        db.query(SchoolClass)
        .filter(
            SchoolClass.name == payload.name.strip(),
            SchoolClass.section == payload.section.strip(),
            SchoolClass.academic_year == payload.academic_year.strip(),
        )
        .first()
    )
    if exists:
        raise HTTPException(status_code=400, detail="This class, section, and academic year already exists.")

    obj = SchoolClass(
        name=payload.name.strip(),
        section=payload.section.strip(),
        academic_year=payload.academic_year.strip(),
    )
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


@router.get("/subjects", response_model=list[SubjectOut])
def list_subjects(user: User = Depends(require_teacher_or_admin), db: Session = Depends(get_db)):
    if is_admin(user):
        return db.query(Subject).order_by(Subject.code).all()
    subject_ids = [
        row.subject_id
        for row in db.query(TeacherAssignment.subject_id)
        .filter(TeacherAssignment.teacher_id == user.id)
        .distinct()
        .all()
    ]
    if not subject_ids:
        return []
    return db.query(Subject).filter(Subject.id.in_(subject_ids)).order_by(Subject.code).all()


@router.post("/subjects", response_model=SubjectOut, status_code=status.HTTP_201_CREATED)
def create_subject(
    payload: SubjectCreate,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    exists = db.query(Subject).filter(Subject.code == payload.code).first()
    if exists:
        raise HTTPException(status_code=400, detail=f"Subject code '{payload.code}' already exists.")
    obj = Subject(name=payload.name.strip(), code=payload.code)
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


@router.get("/assignments", response_model=list[TeacherAssignmentOut])
def list_assignments(user: User = Depends(require_teacher_or_admin), db: Session = Depends(get_db)):
    query = db.query(TeacherAssignment)
    if not is_admin(user):
        query = query.filter(TeacherAssignment.teacher_id == user.id)
    return query.all()


@router.post("/assignments", response_model=TeacherAssignmentOut, status_code=status.HTTP_201_CREATED)
def create_assignment(
    payload: TeacherAssignmentCreate,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    teacher = db.query(User).filter(User.id == payload.teacher_id).first()
    if not teacher or normalize_role(teacher.role) not in {"teacher", "admin", "superadmin"}:
        raise HTTPException(status_code=400, detail="Valid teacher user not found.")
    if not db.query(SchoolClass).filter(SchoolClass.id == payload.class_id).first():
        raise HTTPException(status_code=404, detail="Class not found.")
    if not db.query(Subject).filter(Subject.id == payload.subject_id).first():
        raise HTTPException(status_code=404, detail="Subject not found.")

    exists = (
        db.query(TeacherAssignment)
        .filter(
            TeacherAssignment.teacher_id == payload.teacher_id,
            TeacherAssignment.class_id == payload.class_id,
            TeacherAssignment.subject_id == payload.subject_id,
        )
        .first()
    )
    if exists:
        return exists

    obj = TeacherAssignment(
        teacher_id=payload.teacher_id,
        class_id=payload.class_id,
        subject_id=payload.subject_id,
    )
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


@router.get("/students", response_model=list[StudentProfileOut])
def list_students(
    class_id: int | None = None,
    user: User = Depends(require_teacher_or_admin),
    db: Session = Depends(get_db),
):
    query = db.query(StudentProfile)
    if not is_admin(user):
        assigned_class_ids = [
            row.class_id
            for row in db.query(TeacherAssignment.class_id)
            .filter(TeacherAssignment.teacher_id == user.id)
            .distinct()
            .all()
        ]
        if not assigned_class_ids:
            return []
        query = query.filter(StudentProfile.class_id.in_(assigned_class_ids))
    if class_id is not None:
        query = query.filter(StudentProfile.class_id == class_id)
    return query.order_by(StudentProfile.roll_number).all()


@router.post("/students", response_model=StudentProfileOut, status_code=status.HTTP_201_CREATED)
def create_student_profile(
    payload: StudentProfileCreate,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    student_user = db.query(User).filter(User.id == payload.user_id).first()
    if not student_user:
        raise HTTPException(status_code=404, detail="User not found.")
    if not db.query(SchoolClass).filter(SchoolClass.id == payload.class_id).first():
        raise HTTPException(status_code=404, detail="Class not found.")

    roll = payload.roll_number.strip()
    if db.query(StudentProfile).filter(StudentProfile.user_id == payload.user_id).first():
        raise HTTPException(status_code=400, detail="Student profile already exists for this user.")
    if (
        db.query(StudentProfile)
        .filter(StudentProfile.class_id == payload.class_id, StudentProfile.roll_number == roll)
        .first()
    ):
        raise HTTPException(status_code=400, detail="Roll number already assigned in this class.")

    obj = StudentProfile(user_id=payload.user_id, class_id=payload.class_id, roll_number=roll)
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj
