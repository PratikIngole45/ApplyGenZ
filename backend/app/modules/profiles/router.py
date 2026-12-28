from datetime import datetime, timezone
from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.domain import CareerDomain, JobPreference, UserCareerDomain
from app.models.resume import Resume
from app.models.system import AuditLog
from app.models.user import (
    Certification,
    Education,
    Project,
    Skill,
    User,
    UserProfile,
    UserSkill,
    WorkExperience,
)
from app.modules.auth.dependencies import get_current_user
from app.modules.profiles.schemas import (
    DomainSelectionItem,
    EducationItem,
    ExperienceItem,
    FullProfileResponse,
    JobPreferenceUpdate,
    ProfileUpdateRequest,
    ProjectItem,
    SkillItem,
)

router = APIRouter(prefix="/profile", tags=["Candidate Profile"])


def _compute_completion(profile: UserProfile, edu_count: int, skill_count: int) -> int:
    score = 0
    if profile.full_name:
        score += 20
    if profile.phone or profile.location:
        score += 15
    if profile.linkedin_url or profile.github_url or profile.portfolio_url:
        score += 15
    if edu_count > 0:
        score += 25
    if skill_count > 0:
        score += 25
    return min(score, 100)


def _build_full_profile(user: User, db: Session) -> FullProfileResponse:
    profile = db.query(UserProfile).filter(UserProfile.user_id == user.id).first()
    if not profile:
        profile = UserProfile(user_id=user.id)
        db.add(profile)
        db.commit()
        db.refresh(profile)

    edu = db.query(Education).filter(Education.user_id == user.id).all()
    user_skills = db.query(UserSkill).filter(UserSkill.user_id == user.id).all()
    projects = db.query(Project).filter(Project.user_id == user.id).all()
    exps = db.query(WorkExperience).filter(WorkExperience.user_id == user.id).all()
    certs = db.query(Certification).filter(Certification.user_id == user.id).all()
    domains = db.query(UserCareerDomain).filter(UserCareerDomain.user_id == user.id).all()
    prefs = db.query(JobPreference).filter(JobPreference.user_id == user.id).first()

    return FullProfileResponse(
        user_id=user.id,
        email=user.email,
        personal={
            "full_name": profile.full_name,
            "phone": profile.phone,
            "location": profile.location,
            "linkedin_url": profile.linkedin_url,
            "github_url": profile.github_url,
            "portfolio_url": profile.portfolio_url,
            "headline": profile.headline,
            "summary": profile.summary,
            "profile_completion_pct": profile.profile_completion_pct,
            "is_validated": profile.is_validated,
        },
        education=[
            {
                "id": str(e.id),
                "degree": e.degree,
                "branch": e.branch,
                "specialization": e.specialization,
                "college": e.college,
                "university": e.university,
                "graduation_year": e.graduation_year,
                "cgpa": e.cgpa,
                "is_verified": e.is_verified,
            }
            for e in edu
        ],
        skills=[
            {
                "name": us.skill.name,
                "category": us.skill.category,
                "proficiency": us.proficiency,
                "source": us.source,
            }
            for us in user_skills
        ],
        projects=[
            {
                "id": str(p.id),
                "title": p.title,
                "description": p.description,
                "tech_stack": p.tech_stack,
                "project_url": p.project_url,
                "is_verified": p.is_verified,
            }
            for p in projects
        ],
        work_experience=[
            {
                "id": str(w.id),
                "company": w.company,
                "role_title": w.role_title,
                "employment_type": w.employment_type,
                "location": w.location,
                "is_current": w.is_current,
                "description": w.description,
                "is_verified": w.is_verified,
            }
            for w in exps
        ],
        certifications=[
            {
                "id": str(c.id),
                "name": c.name,
                "issuer": c.issuer,
                "credential_url": c.credential_url,
                "is_verified": c.is_verified,
            }
            for c in certs
        ],
        domains=[
            {
                "slug": d.domain.slug,
                "name": d.domain.name,
                "is_primary": d.is_primary,
                "confidence_score": d.confidence_score,
                "source": d.source,
            }
            for d in domains
            if d.domain is not None
        ],
        preferences={
            "preferred_categories": prefs.preferred_categories if prefs else [],
            "preferred_titles": prefs.preferred_titles if prefs else [],
            "preferred_technologies": prefs.preferred_technologies if prefs else [],
            "excluded_industries": prefs.excluded_industries if prefs else [],
            "employment_types": prefs.employment_types if prefs else ["internship", "full_time"],
            "work_modes": prefs.work_modes if prefs else ["remote", "hybrid", "onsite"],
            "preferred_locations": prefs.preferred_locations if prefs else [],
            "min_salary": prefs.min_salary if prefs else None,
            "experience_level": prefs.experience_level if prefs else "fresher",
        },
    )


@router.get("", response_model=FullProfileResponse)
def get_profile(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return _build_full_profile(current_user, db)


@router.put("", response_model=FullProfileResponse)
def update_profile(
    payload: ProfileUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    profile = db.query(UserProfile).filter(UserProfile.user_id == current_user.id).first()
    if not profile:
        profile = UserProfile(user_id=current_user.id)
        db.add(profile)

    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(profile, field, value)

    edu_count = db.query(Education).filter(Education.user_id == current_user.id).count()
    skill_count = db.query(UserSkill).filter(UserSkill.user_id == current_user.id).count()
    profile.profile_completion_pct = _compute_completion(profile, edu_count, skill_count)
    db.commit()
    return _build_full_profile(current_user, db)


@router.put("/education", response_model=FullProfileResponse)
def replace_education(
    items: List[EducationItem],
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    db.query(Education).filter(Education.user_id == current_user.id).delete()
    for item in items:
        db.add(Education(user_id=current_user.id, **item.model_dump()))
    db.commit()
    return _build_full_profile(current_user, db)


@router.put("/skills", response_model=FullProfileResponse)
def replace_skills(
    items: List[SkillItem],
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    db.query(UserSkill).filter(UserSkill.user_id == current_user.id).delete()
    for item in items:
        norm = item.name.strip().lower()
        if not norm:
            continue
        skill = db.query(Skill).filter(Skill.normalized_name == norm).first()
        if not skill:
            skill = Skill(name=item.name.strip(), normalized_name=norm, category=item.category)
            db.add(skill)
            db.flush()
        db.add(
            UserSkill(
                user_id=current_user.id,
                skill_id=skill.id,
                proficiency=item.proficiency,
                source="manual",
            )
        )
    db.commit()
    return _build_full_profile(current_user, db)


@router.put("/projects", response_model=FullProfileResponse)
def replace_projects(
    items: List[ProjectItem],
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    db.query(Project).filter(Project.user_id == current_user.id).delete()
    for item in items:
        db.add(Project(user_id=current_user.id, **item.model_dump()))
    db.commit()
    return _build_full_profile(current_user, db)


@router.put("/experience", response_model=FullProfileResponse)
def replace_experience(
    items: List[ExperienceItem],
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    db.query(WorkExperience).filter(WorkExperience.user_id == current_user.id).delete()
    for item in items:
        db.add(WorkExperience(user_id=current_user.id, **item.model_dump()))
    db.commit()
    return _build_full_profile(current_user, db)


@router.put("/domains", response_model=FullProfileResponse)
def update_domains(
    items: List[DomainSelectionItem],
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    db.query(UserCareerDomain).filter(UserCareerDomain.user_id == current_user.id).delete()
    for item in items:
        domain = db.query(CareerDomain).filter(CareerDomain.slug == item.slug).first()
        if not domain:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Unknown domain: {item.slug}")
        db.add(
            UserCareerDomain(
                user_id=current_user.id,
                domain_id=domain.id,
                is_primary=item.is_primary,
                confidence_score=1.0,
                source="user",
            )
        )
    db.commit()
    return _build_full_profile(current_user, db)


@router.put("/preferences", response_model=FullProfileResponse)
def update_preferences(
    payload: JobPreferenceUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    prefs = db.query(JobPreference).filter(JobPreference.user_id == current_user.id).first()
    if not prefs:
        prefs = JobPreference(user_id=current_user.id)
        db.add(prefs)
    for field, value in payload.model_dump().items():
        setattr(prefs, field, value)
    db.commit()
    return _build_full_profile(current_user, db)


@router.get("/export")
def export_user_data(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    profile_data = _build_full_profile(current_user, db).model_dump(mode="json")
    resumes = db.query(Resume).filter(Resume.user_id == current_user.id, Resume.deleted_at.is_(None)).all()
    profile_data["resumes"] = [
        {
            "id": str(r.id),
            "title": r.title,
            "is_primary": r.is_primary,
            "versions": [{"version": v.version_number, "file_name": v.file_name} for v in r.versions],
        }
        for r in resumes
    ]
    db.add(
        AuditLog(
            actor_user_id=current_user.id,
            action="user.data_export",
            resource_type="user",
            resource_id=str(current_user.id),
        )
    )
    db.commit()
    return profile_data


@router.delete("", status_code=status.HTTP_200_OK)
def delete_account(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    current_user.deleted_at = datetime.now(timezone.utc)
    current_user.is_active = False
    current_user.email = f"deleted_{current_user.id}@anonymized.local"
    db.query(Resume).filter(Resume.user_id == current_user.id).update(
        {"deleted_at": datetime.now(timezone.utc)}
    )
    db.add(
        AuditLog(
            actor_user_id=current_user.id,
            action="user.account_delete",
            resource_type="user",
            resource_id=str(current_user.id),
        )
    )
    db.commit()
    return {"message": "Account anonymized and scheduled for purge"}
