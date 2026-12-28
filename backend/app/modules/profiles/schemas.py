import uuid
from datetime import date
from typing import List, Optional
from pydantic import BaseModel, Field


class ProfileUpdateRequest(BaseModel):
    full_name: Optional[str] = Field(default=None, max_length=255)
    phone: Optional[str] = Field(default=None, max_length=50)
    location: Optional[str] = Field(default=None, max_length=255)
    linkedin_url: Optional[str] = Field(default=None, max_length=512)
    github_url: Optional[str] = Field(default=None, max_length=512)
    portfolio_url: Optional[str] = Field(default=None, max_length=512)
    headline: Optional[str] = Field(default=None, max_length=255)
    summary: Optional[str] = None
    is_validated: Optional[bool] = None


class EducationItem(BaseModel):
    degree: str = Field(max_length=128)
    branch: Optional[str] = Field(default=None, max_length=128)
    specialization: Optional[str] = Field(default=None, max_length=128)
    college: Optional[str] = Field(default=None, max_length=255)
    university: Optional[str] = Field(default=None, max_length=255)
    graduation_year: Optional[int] = Field(default=None, ge=1970, le=2040)
    cgpa: Optional[float] = Field(default=None, ge=0.0, le=10.0)
    is_verified: bool = True


class SkillItem(BaseModel):
    name: str = Field(max_length=128)
    category: str = Field(default="technical", max_length=64)
    proficiency: str = Field(default="intermediate", max_length=32)


class ProjectItem(BaseModel):
    title: str = Field(max_length=255)
    description: Optional[str] = None
    tech_stack: List[str] = Field(default_factory=list)
    project_url: Optional[str] = Field(default=None, max_length=512)
    start_date: Optional[date] = None
    end_date: Optional[date] = None
    is_verified: bool = True


class ExperienceItem(BaseModel):
    company: str = Field(max_length=255)
    role_title: str = Field(max_length=255)
    employment_type: str = Field(default="internship", max_length=64)
    location: Optional[str] = Field(default=None, max_length=255)
    start_date: Optional[date] = None
    end_date: Optional[date] = None
    is_current: bool = False
    description: Optional[str] = None
    is_verified: bool = True


class DomainSelectionItem(BaseModel):
    slug: str
    is_primary: bool = False


class JobPreferenceUpdate(BaseModel):
    preferred_categories: List[str] = Field(default_factory=list)
    preferred_titles: List[str] = Field(default_factory=list)
    preferred_technologies: List[str] = Field(default_factory=list)
    excluded_industries: List[str] = Field(default_factory=list)
    employment_types: List[str] = Field(default_factory=lambda: ["internship", "full_time"])
    work_modes: List[str] = Field(default_factory=lambda: ["remote", "hybrid", "onsite"])
    preferred_locations: List[str] = Field(default_factory=list)
    min_salary: Optional[int] = Field(default=None, ge=0)
    experience_level: str = Field(default="fresher", max_length=64)


class FullProfileResponse(BaseModel):
    user_id: uuid.UUID
    email: str
    personal: dict
    education: List[dict]
    skills: List[dict]
    projects: List[dict]
    work_experience: List[dict]
    certifications: List[dict]
    domains: List[dict]
    preferences: dict
