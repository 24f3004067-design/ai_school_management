from sqlalchemy import Column, Integer, String, ForeignKey, DateTime
from sqlalchemy.orm import relationship
from app.database import Base
from app.models.authmodel import get_current_time


class Exam(Base):
    
    __tablename__ = "exams"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(150), nullable=False)
    subject = Column(String(100), nullable=False)
    class_name = Column(String(30), nullable=False)
    created_by = Column(Integer, ForeignKey("users.id"), nullable=False)
    approved_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    status = Column(String(30), nullable=False, default="draft")
    created_at = Column(DateTime(timezone=True), default=get_current_time)
    updated_at = Column(
        DateTime(timezone=True),
        default=get_current_time,
        onupdate=get_current_time
    )
    creator = relationship("User", foreign_keys=[created_by])
    approver = relationship("User", foreign_keys=[approved_by])
    answer_keys = relationship("MasterAnswerKey", back_populates="exam")
    submissions = relationship("OMRSubmission", back_populates="exam")
    results = relationship("ExamResult", back_populates="exam") 