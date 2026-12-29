from sqlalchemy import Column, Integer, String, ForeignKey, Numeric, DateTime, UniqueConstraint
from sqlalchemy.orm import relationship

from app.database import Base
from app.models.authmodel import get_current_time


class StudentAnswer(Base):
    __tablename__ = "student_answers"

    id = Column(Integer, primary_key=True, index=True)
    submission_id = Column(Integer, ForeignKey("omr_submissions.id"), nullable=False)
    answer_key_id = Column(Integer, ForeignKey("master_answer_keys.id"), nullable=False)
    selected_answer = Column(String(10), nullable=True)
    marks_obtained = Column(Numeric(6, 2), default=0)
    created_at = Column(DateTime(timezone=True), default=get_current_time)
    updated_at = Column(
        DateTime(timezone=True),
        default=get_current_time,
        onupdate=get_current_time
    )
    submission = relationship("OMRSubmission", back_populates="answers")
    answer_key = relationship("MasterAnswerKey", back_populates="student_answers")
    __table_args__ = (
        UniqueConstraint("submission_id", "answer_key_id"),
    )