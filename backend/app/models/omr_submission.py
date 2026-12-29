from sqlalchemy import Column, Integer, String, ForeignKey, DateTime, Text
from sqlalchemy.orm import relationship

from app.database import Base
from app.models.authmodel import get_current_time


class OMRSubmission(Base):
    __tablename__ = "omr_submissions"

    id = Column(Integer, primary_key=True, index=True)
    exam_id = Column(Integer, ForeignKey("exams.id"), nullable=False)
    student_id = Column(Integer, ForeignKey("students.id"), nullable=True)
    uploaded_by = Column(Integer, ForeignKey("users.id"), nullable=False)
    image_path = Column(Text, nullable=False)
    status = Column(String(30), default="uploaded")
    created_at = Column(DateTime(timezone=True), default=get_current_time)
    updated_at = Column(
        DateTime(timezone=True),
        default=get_current_time,
        onupdate=get_current_time
    )
    exam = relationship("Exam", back_populates="submissions")
    student = relationship("Student", back_populates="submissions")
    uploader = relationship("User")
    answers = relationship("StudentAnswer", back_populates="submission")