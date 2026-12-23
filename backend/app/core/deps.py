"""Authentication and role-based access control dependencies."""

from fastapi import Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.security import get_active_token_payload
from app.database import get_db
from app.models.academics import TeacherAssignment
from app.models.auth.authmodel import User

ADMIN_ROLES = {"admin", "superadmin"}
STAFF_ROLES = {"admin", "superadmin", "teacher"}


def normalize_role(role: object) -> str:
    value = getattr(role, "value", role)
    return str(value or "").strip().lower()


def is_admin(user: User) -> bool:
    return normalize_role(user.role) in ADMIN_ROLES


def is_teacher(user: User) -> bool:
    return normalize_role(user.role) == "teacher"


def get_current_user(
    payload: dict = Depends(get_active_token_payload),
    db: Session = Depends(get_db),
) -> User:
    sub = payload.get("sub")
    if not sub:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication token.",
        )
    try:
        user_id = int(sub)
    except (TypeError, ValueError) as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid user identifier in token.",
        ) from exc

    user = db.query(User).filter(User.id == user_id).first()
    if not user or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User account not found or inactive.",
        )
    return user


def require_admin(user: User = Depends(get_current_user)) -> User:
    if not is_admin(user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Administrator permission required.",
        )
    return user


def require_teacher_or_admin(user: User = Depends(get_current_user)) -> User:
    if normalize_role(user.role) not in STAFF_ROLES:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Teacher or administrator permission required.",
        )
    return user


def ensure_class_subject_access(db: Session, user: User, class_id: int, subject_id: int) -> None:
    """Enforce that admins access all pairs while teachers access only assigned class/subject pairs."""
    if is_admin(user):
        return
    if not is_teacher(user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to manage this exam.",
        )
    assigned = (
        db.query(TeacherAssignment)
        .filter(
            TeacherAssignment.teacher_id == user.id,
            TeacherAssignment.class_id == class_id,
            TeacherAssignment.subject_id == subject_id,
        )
        .first()
    )
    if not assigned:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not assigned to this class and subject.",
        )
