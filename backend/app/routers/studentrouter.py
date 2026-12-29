from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.orm import Session

from app.core.security import require_roles
from app.database import get_db
from app.schemas.studentschema import (
    AvailableStudentUser,
    StudentCreate,
    StudentResponse,
    StudentUpdate,
)
from app.services.student_service import (
    create_student,
    delete_student,
    get_available_student_users,
    get_student,
    get_students,
    update_student,
)

router = APIRouter(prefix="/students", tags=["Students"])


@router.post(
    "",
    response_model=StudentResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_roles("admin"))],
)
def create(
    student: StudentCreate,
    db: Session = Depends(get_db),
):
    return create_student(student, db)


@router.get(
    "",
    response_model=list[StudentResponse],
    dependencies=[Depends(require_roles("admin", "teacher"))],
)
def list_all(db: Session = Depends(get_db)):
    return get_students(db)


@router.get(
    "/available-users",
    response_model=list[AvailableStudentUser],
    dependencies=[Depends(require_roles("admin"))],
)
def list_available_users(db: Session = Depends(get_db)):
    return get_available_student_users(db)


@router.get(
    "/{student_id}",
    response_model=StudentResponse,
    dependencies=[Depends(require_roles("admin", "teacher"))],
)
def get_one(student_id: int, db: Session = Depends(get_db)):
    return get_student(student_id, db)


@router.put(
    "/{student_id}",
    response_model=StudentResponse,
    dependencies=[Depends(require_roles("admin"))],
)
def update(
    student_id: int,
    student: StudentUpdate,
    db: Session = Depends(get_db),
):
    return update_student(student_id, student, db)


@router.delete(
    "/{student_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(require_roles("admin"))],
)
def delete(student_id: int, db: Session = Depends(get_db)):
    delete_student(student_id, db)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
