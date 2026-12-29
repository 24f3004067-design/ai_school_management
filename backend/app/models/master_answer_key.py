from sqlalchemy import Column, Integer, String, ForeignKey, Numeric, DateTime, UniqueConstraint
from sqlalchemy.orm import relationship

from app.database import Base
from app.models.authmodel import get_current_time

class MasterAnswerKey(Base):
    __tablename__ = "master_answer_keys"

    id = Column(Integer, primary_key=True, index=True)
    exam_id = Column(Integer, ForeignKey("exams.id"), nullable=False)
    question_number = Column(Integer, nullable=False)
    correct_answer = Column(String(10), nullable=False)
    marks = Column(Numeric(6, 2), nullable=False)
    chapter = Column(String(150))
    concept = Column(String(150))
    created_at = Column(DateTime(timezone=True), default=get_current_time)
    updated_at = Column(
        DateTime(timezone=True),
        default=get_current_time,
        onupdate=get_current_time
    )

    exam = relationship("Exam", back_populates="answer_keys")
    student_answers = relationship("StudentAnswer", back_populates="answer_key")

    __table_args__ = (
        UniqueConstraint("exam_id", "question_number"),
    )