"""Idempotently seed three demo login accounts (admin, teacher, student) for local testing.

Run from backend/:
    .\\venv\\Scripts\\python.exe -m scripts.seed_demo_users
"""

from app.core.security import hash_password
from app.database import Base, SessionLocal, engine
import app.models  # noqa: F401
from app.models.auth.authmodel import User

DEMO_USERS = [
    ("demo_admin", "admin@school.edu", "admin1234", "admin"),
    ("demo_teacher", "teacher@school.edu", "teacher1234", "teacher"),
    ("demo_student", "student@school.edu", "student1234", "student"),
]


def seed() -> None:
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        for username, email, password, role in DEMO_USERS:
            existing = db.query(User).filter(User.email == email).first()
            if existing:
                print(f"SKIP {email} (already exists as role={existing.role})")
                continue
            user = User(
                username=username,
                email=email,
                role=role,
                hashed_password=hash_password(password),
                is_active=True,
            )
            db.add(user)
            db.commit()
            print(f"CREATED {email} (role={role})")
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


if __name__ == "__main__":
    seed()
