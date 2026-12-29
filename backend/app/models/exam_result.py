from sqlalchemy import Column, Integer, String, ForeignKey, Numeric, DateTime
from sqlalchemy.orm import relationship
from app.database import Base
from app.models.authmodel import get_current_time


class ExamResult(Base):
    __tablename__ = "exam_results"

    id = Column(Integer, primary_key=True, index=True)
    exam_id = Column(Integer, ForeignKey("exams.id"))
    student_id = Column(Integer, ForeignKey("students.id"))
    total_marks = Column(Numeric(8, 2), default=0)
    percentage = Column(Numeric(5, 2), default=0)
    status = Column(String(20), default="processing")
    created_at = Column(DateTime(timezone=True), default=get_current_time)
    updated_at = Column(
        DateTime(timezone=True),
        default=get_current_time,
        onupdate=get_current_time
    )

    exam = relationship("Exam", back_populates="results")
    student = relationship("Student", back_populates="results")