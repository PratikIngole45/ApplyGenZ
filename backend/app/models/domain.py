import uuid
from typing import Optional

from sqlalchemy import Boolean, Float, ForeignKey, Integer, JSON, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base, GUID, TimestampMixin


class CareerDomain(Base, TimestampMixin):
    __tablename__ = "career_domains"

    id: Mapped[uuid.UUID] = mapped_column(GUID, primary_key=True, default=uuid.uuid4)
    slug: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(128), nullable=False)
    parent_domain_id: Mapped[Optional[uuid.UUID]] = mapped_column(GUID, ForeignKey("career_domains.id"), nullable=True)
    keywords: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    excluded_keywords: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


class UserCareerDomain(Base, TimestampMixin):
    __tablename__ = "user_career_domains"
    __table_args__ = (UniqueConstraint("user_id", "domain_id", name="uq_user_career_domain"),)

    id: Mapped[uuid.UUID] = mapped_column(GUID, primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(GUID, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    domain_id: Mapped[uuid.UUID] = mapped_column(GUID, ForeignKey("career_domains.id", ondelete="CASCADE"), nullable=False)
    is_primary: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    confidence_score: Mapped[float] = mapped_column(Float, default=1.0, nullable=False)
    source: Mapped[str] = mapped_column(String(32), default="ai", nullable=False)

    domain: Mapped["CareerDomain"] = relationship()


class JobPreference(Base, TimestampMixin):
    __tablename__ = "job_preferences"

    id: Mapped[uuid.UUID] = mapped_column(GUID, primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(GUID, ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    preferred_categories: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    preferred_titles: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    preferred_technologies: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    excluded_industries: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    employment_types: Mapped[list] = mapped_column(JSON, default=lambda: ["internship", "full_time"], nullable=False)
    work_modes: Mapped[list] = mapped_column(JSON, default=lambda: ["remote", "hybrid", "onsite"], nullable=False)
    preferred_locations: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    min_salary: Mapped[Optional[int]] = mapped_column(Integer)
    experience_level: Mapped[str] = mapped_column(String(64), default="fresher", nullable=False)
