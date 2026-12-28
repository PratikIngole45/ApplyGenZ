import uuid
from datetime import datetime
from typing import Optional

from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, JSON, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base, GUID, TimestampMixin


class JobSource(Base, TimestampMixin):
    __tablename__ = "job_sources"

    id: Mapped[uuid.UUID] = mapped_column(GUID, primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(String(128), unique=True, nullable=False)
    adapter_key: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    base_url: Mapped[Optional[str]] = mapped_column(String(512))
    is_enabled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    last_sync_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))
    last_sync_status: Mapped[Optional[str]] = mapped_column(String(64))

    capability: Mapped[Optional["SourceCapability"]] = relationship(back_populates="source", uselist=False, cascade="all, delete-orphan")


class SourceCapability(Base, TimestampMixin):
    __tablename__ = "source_capabilities"

    id: Mapped[uuid.UUID] = mapped_column(GUID, primary_key=True, default=uuid.uuid4)
    source_id: Mapped[uuid.UUID] = mapped_column(GUID, ForeignKey("job_sources.id", ondelete="CASCADE"), unique=True, nullable=False)
    job_discovery_authorized: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    job_details_authorized: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    direct_apply_authorized: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    assisted_apply_supported: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    rate_limit_per_hour: Mapped[int] = mapped_column(Integer, default=60, nullable=False)
    requires_oauth: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    notes: Mapped[Optional[str]] = mapped_column(Text)

    source: Mapped["JobSource"] = relationship(back_populates="capability")


class Job(Base, TimestampMixin):
    __tablename__ = "jobs"
    __table_args__ = (UniqueConstraint("source_id", "external_job_id", name="uq_job_source_external"),)

    id: Mapped[uuid.UUID] = mapped_column(GUID, primary_key=True, default=uuid.uuid4)
    source_id: Mapped[uuid.UUID] = mapped_column(GUID, ForeignKey("job_sources.id", ondelete="CASCADE"), index=True, nullable=False)
    external_job_id: Mapped[str] = mapped_column(String(255), nullable=False)
    normalized_url: Mapped[str] = mapped_column(String(1024), index=True, nullable=False)
    content_fingerprint: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    title: Mapped[str] = mapped_column(String(255), index=True, nullable=False)
    company: Mapped[str] = mapped_column(String(255), index=True, nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    responsibilities: Mapped[Optional[str]] = mapped_column(Text)
    education_requirements: Mapped[Optional[str]] = mapped_column(Text)
    experience_min_years: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    experience_max_years: Mapped[Optional[float]] = mapped_column(Float)
    employment_type: Mapped[str] = mapped_column(String(64), default="full_time", index=True, nullable=False)
    salary_min: Mapped[Optional[int]] = mapped_column(Integer)
    salary_max: Mapped[Optional[int]] = mapped_column(Integer)
    salary_currency: Mapped[str] = mapped_column(String(16), default="INR", nullable=False)
    location: Mapped[str] = mapped_column(String(255), default="Remote", nullable=False)
    work_mode: Mapped[str] = mapped_column(String(32), default="remote", index=True, nullable=False)
    application_deadline: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))
    posted_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))
    original_url: Mapped[str] = mapped_column(String(1024), nullable=False)
    application_method: Mapped[str] = mapped_column(String(32), default="assisted", nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="active", index=True, nullable=False)
    embedding_vector: Mapped[Optional[list]] = mapped_column(JSON)

    source: Mapped["JobSource"] = relationship()
    skills: Mapped[list["JobSkill"]] = relationship(back_populates="job", cascade="all, delete-orphan")
    classifications: Mapped[list["JobClassification"]] = relationship(back_populates="job", cascade="all, delete-orphan")


class JobSkill(Base, TimestampMixin):
    __tablename__ = "job_skills"
    __table_args__ = (UniqueConstraint("job_id", "skill_id", name="uq_job_skill"),)

    id: Mapped[uuid.UUID] = mapped_column(GUID, primary_key=True, default=uuid.uuid4)
    job_id: Mapped[uuid.UUID] = mapped_column(GUID, ForeignKey("jobs.id", ondelete="CASCADE"), index=True, nullable=False)
    skill_id: Mapped[uuid.UUID] = mapped_column(GUID, ForeignKey("skills.id", ondelete="CASCADE"), nullable=False)
    requirement_type: Mapped[str] = mapped_column(String(32), default="required", nullable=False)

    job: Mapped["Job"] = relationship(back_populates="skills")
    skill: Mapped["Skill"] = relationship("Skill")


class JobClassification(Base, TimestampMixin):
    __tablename__ = "job_classifications"

    id: Mapped[uuid.UUID] = mapped_column(GUID, primary_key=True, default=uuid.uuid4)
    job_id: Mapped[uuid.UUID] = mapped_column(GUID, ForeignKey("jobs.id", ondelete="CASCADE"), index=True, nullable=False)
    domain_id: Mapped[Optional[uuid.UUID]] = mapped_column(GUID, ForeignKey("career_domains.id", ondelete="SET NULL"), nullable=True)
    confidence_score: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    classification_status: Mapped[str] = mapped_column(String(32), default="unclassified", index=True, nullable=False)
    explanation: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    reviewed_by: Mapped[Optional[uuid.UUID]] = mapped_column(GUID, nullable=True)

    job: Mapped["Job"] = relationship(back_populates="classifications")


class JobMatch(Base, TimestampMixin):
    __tablename__ = "job_matches"
    __table_args__ = (UniqueConstraint("user_id", "job_id", name="uq_user_job_match"),)

    id: Mapped[uuid.UUID] = mapped_column(GUID, primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(GUID, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    job_id: Mapped[uuid.UUID] = mapped_column(GUID, ForeignKey("jobs.id", ondelete="CASCADE"), index=True, nullable=False)
    stage1_passed: Mapped[bool] = mapped_column(Boolean, default=False, index=True, nullable=False)
    exclusion_reason: Mapped[Optional[str]] = mapped_column(String(512))
    overall_score: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    semantic_score: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    skill_score: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    education_score: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    experience_score: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    preference_score: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    matching_skills: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    missing_skills: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    explanation: Mapped[Optional[str]] = mapped_column(Text)
    is_saved: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    viewed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))
