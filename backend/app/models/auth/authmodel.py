from datetime import datetime, timezone
from sqlalchemy import Column, Integer,Boolean, String, DateTime, Enum
from database import Base


def get_current_time():
    return datetime.now(timezone.utc)

UserRole = Enum(
    "admin",
    "teacher",
    "student",
    name="user_role"
)


class User(Base):

    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(100), unique=True, index=True, nullable=False)
    email = Column(String(150), unique=True, index=True, nullable=False)
    role = Column(UserRole, nullable=False, default="student")
    hashed_password = Column(String(255), nullable=False)
    created_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=get_current_time
    )
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False, 
        default=get_current_time,
        onupdate=get_current_time
    )

    is_active = Column(Boolean, nullable=False, default=True)


class BlacklistedToken(Base):

    __tablename__ = "blacklisted_tokens"

    id = Column(Integer, primary_key=True, index=True)
    token = Column(String(512), unique=True, index=True, nullable=False)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    blacklisted_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=get_current_time
    )
