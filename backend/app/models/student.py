from sqlalchemy import (
    Column, Integer, String, DateTime,
    ForeignKey, UniqueConstraint
)
from sqlalchemy.orm import relationship

from app.database import Base
from app.models.authmodel import get_current_time


class Student(Base):

    __tablename__ = "students"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(
        Integer,
        ForeignKey("users.id"),
        unique=True,
        nullable=False
    )
    roll_number = Column(String(50), nullable=False)
    class_name = Column(String(30), nullable=False)
    section = Column(String(20), nullable=True)
    created_at = Column(DateTime(timezone=True), default=get_current_time)
    updated_at = Column(
        DateTime(timezone=True),
        default=get_current_time,
        onupdate=get_current_time
    )
    user = relationship("User") 
    submissions = relationship("OMRSubmission", back_populates="student") 
    results = relationship("ExamResult", back_populates="student")
    __table_args__ = (
        UniqueConstraint("class_name", "section", "roll_number"),
    )