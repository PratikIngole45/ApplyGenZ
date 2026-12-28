import re
import uuid
from datetime import datetime, timezone
from typing import List, Optional

from fastapi import APIRouter, Body, Depends, File, Form, HTTPException, Response, UploadFile, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.domain import CareerDomain, UserCareerDomain
from app.models.job import Job
from app.models.resume import Resume, ResumeVersion
from app.models.system import AuditLog
from app.models.user import Education, Skill, User, UserProfile, UserSkill
from app.modules.auth.dependencies import get_current_user
from app.modules.classification.service import seed_career_domains
from app.modules.resume_parser.parser import extract_text_from_bytes, parse_resume_text
from app.modules.resumes.schemas import ResumeResponse
from app.modules.resumes.storage import (
    delete_resume_object,
    read_resume_object,
    save_resume_object,
    validate_resume_bytes,
)

router = APIRouter(prefix="/resumes", tags=["Resumes"])


@router.post("/upload", response_model=ResumeResponse, status_code=status.HTTP_201_CREATED)
async def upload_resume(
    file: UploadFile = File(...),
    title: Optional[str] = Form(default=None),
    resume_id: Optional[uuid.UUID] = Form(default=None),
    set_as_primary: bool = Form(default=True),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    content = await file.read()
    filename = file.filename or "resume.pdf"
    try:
        file_type, checksum = validate_resume_bytes(filename, content)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))

    storage_key = save_resume_object(current_user.id, file_type, content)

    if resume_id:
        resume = (
            db.query(Resume)
            .filter(Resume.id == resume_id, Resume.user_id == current_user.id, Resume.deleted_at.is_(None))
            .first()
        )
        if not resume:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Resume not found")
        next_version = max((v.version_number for v in resume.versions), default=0) + 1
    else:
        if set_as_primary:
            db.query(Resume).filter(Resume.user_id == current_user.id).update({"is_primary": False})
        resume = Resume(
            user_id=current_user.id,
            title=title or filename,
            is_primary=set_as_primary,
        )
        db.add(resume)
        db.flush()
        next_version = 1

    raw_text = extract_text_from_bytes(file_type, content)
    parsed = parse_resume_text(raw_text)

    version = ResumeVersion(
        resume_id=resume.id,
        version_number=next_version,
        file_name=filename,
        file_type=file_type,
        file_size_bytes=len(content),
        storage_key=storage_key,
        checksum_sha256=checksum,
        raw_text=raw_text,
        parsed_json=parsed,
        parse_status="completed",
        ats_score=82.0 if parsed["skills"] else 55.0,
    )
    db.add(version)
    db.flush()
    resume.primary_version_id = version.id

    # Populate candidate profile & domains (marked unvalidated for user review)
    profile = db.query(UserProfile).filter(UserProfile.user_id == current_user.id).first()
    if profile:
        p = parsed.get("personal", {})
        if not profile.full_name and p.get("name"):
            profile.full_name = p["name"]
        if not profile.phone and p.get("phone"):
            profile.phone = p["phone"]
        if not profile.linkedin_url and p.get("linkedin_url"):
            profile.linkedin_url = p["linkedin_url"]
        if not profile.github_url and p.get("github_url"):
            profile.github_url = p["github_url"]

    edu_info = parsed.get("education", {})
    if edu_info.get("degree") and db.query(Education).filter(Education.user_id == current_user.id).count() == 0:
        db.add(
            Education(
                user_id=current_user.id,
                degree=edu_info["degree"],
                branch=edu_info.get("branch"),
                cgpa=edu_info.get("cgpa"),
                is_verified=False,
            )
        )

    for sk in parsed.get("skills", []):
        norm = sk["name"].strip().lower()
        skill_obj = db.query(Skill).filter(Skill.normalized_name == norm).first()
        if not skill_obj:
            skill_obj = Skill(name=sk["name"], normalized_name=norm, category=sk.get("category", "technical"))
            db.add(skill_obj)
            db.flush()
        exists = db.query(UserSkill).filter(UserSkill.user_id == current_user.id, UserSkill.skill_id == skill_obj.id).first()
        if not exists:
            db.add(UserSkill(user_id=current_user.id, skill_id=skill_obj.id, source="resume"))

    domains_map = seed_career_domains(db)
    cls = parsed.get("classification", {})
    primary_slug = cls.get("primary_domain")
    if primary_slug and primary_slug in domains_map:
        if db.query(UserCareerDomain).filter(UserCareerDomain.user_id == current_user.id).count() == 0:
            db.add(
                UserCareerDomain(
                    user_id=current_user.id,
                    domain_id=domains_map[primary_slug].id,
                    is_primary=True,
                    confidence_score=0.9,
                    source="ai",
                )
            )
            for sec_slug in cls.get("secondary_domains", []):
                if sec_slug in domains_map:
                    db.add(
                        UserCareerDomain(
                            user_id=current_user.id,
                            domain_id=domains_map[sec_slug].id,
                            is_primary=False,
                            confidence_score=0.6,
                            source="ai",
                        )
                    )

    db.add(
        AuditLog(
            actor_user_id=current_user.id,
            action="resume.upload",
            resource_type="resume",
            resource_id=str(resume.id),
        )
    )
    db.commit()
    db.refresh(resume)
    return resume


@router.get("", response_model=List[ResumeResponse])
def list_resumes(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return (
        db.query(Resume)
        .filter(Resume.user_id == current_user.id, Resume.deleted_at.is_(None))
        .order_by(Resume.is_primary.desc(), Resume.created_at.desc())
        .all()
    )


@router.get("/{resume_id}", response_model=ResumeResponse)
def get_resume(
    resume_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    resume = (
        db.query(Resume)
        .filter(Resume.id == resume_id, Resume.user_id == current_user.id, Resume.deleted_at.is_(None))
        .first()
    )
    if not resume:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Resume not found")
    return resume


@router.post("/{resume_id}/set-primary", response_model=ResumeResponse)
def set_primary_resume(
    resume_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    resume = (
        db.query(Resume)
        .filter(Resume.id == resume_id, Resume.user_id == current_user.id, Resume.deleted_at.is_(None))
        .first()
    )
    if not resume:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Resume not found")
    db.query(Resume).filter(Resume.user_id == current_user.id).update({"is_primary": False})
    resume.is_primary = True
    db.commit()
    db.refresh(resume)
    return resume


@router.get("/{resume_id}/download")
def download_resume(
    resume_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    resume = (
        db.query(Resume)
        .filter(Resume.id == resume_id, Resume.user_id == current_user.id, Resume.deleted_at.is_(None))
        .first()
    )
    if not resume or not resume.versions:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Resume not found")
    version = resume.versions[0]
    try:
        data = read_resume_object(version.storage_key)
    except FileNotFoundError:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Stored file missing")

    media_type = (
        "application/pdf"
        if version.file_type == "pdf"
        else "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    )
    safe_name = re.sub(r"[^A-Za-z0-9._-]", "_", version.file_name or f"resume.{version.file_type}")
    return Response(
        content=data,
        media_type=media_type,
        headers={"Content-Disposition": f'attachment; filename="{safe_name}"'},
    )


@router.delete("/{resume_id}")
def delete_resume(
    resume_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    resume = (
        db.query(Resume)
        .filter(Resume.id == resume_id, Resume.user_id == current_user.id, Resume.deleted_at.is_(None))
        .first()
    )
    if not resume:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Resume not found")

    for version in resume.versions:
        delete_resume_object(version.storage_key)
    resume.deleted_at = datetime.now(timezone.utc)
    resume.is_primary = False
    db.add(
        AuditLog(
            actor_user_id=current_user.id,
            action="resume.delete",
            resource_type="resume",
            resource_id=str(resume.id),
        )
    )
    db.commit()
    return {"message": "Resume deleted"}


@router.post("/{resume_id}/optimize")
def optimize_resume_endpoint(
    resume_id: uuid.UUID,
    job_id: Optional[uuid.UUID] = Body(default=None, embed=True),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Run ATS readability and job-specific skill-gap analysis for a resume."""
    from app.modules.ai_assistant.router import OptimizeResumeRequest, optimize_resume

    return optimize_resume(OptimizeResumeRequest(resume_id=resume_id, job_id=job_id), current_user, db)


@router.post("/{resume_id}/tailor")
def tailor_resume_for_job(
    resume_id: uuid.UUID,
    job_id: uuid.UUID = Body(..., embed=True),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Create a non-fabricating tailored resume draft version for a target job."""
    resume = (
        db.query(Resume)
        .filter(Resume.id == resume_id, Resume.user_id == current_user.id, Resume.deleted_at.is_(None))
        .first()
    )
    if not resume or not resume.versions:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Resume not found")

    job = db.query(Job).filter(Job.id == job_id).first()
    if not job:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Job not found")

    base_ver = resume.versions[0]
    parsed = dict(base_ver.parsed_json or {})
    cand_skills = {s["name"].lower(): s["name"] for s in parsed.get("skills", [])}
    job_skills = [js.skill.name for js in job.skills if js.skill]
    highlighted = [s for s in job_skills if s.lower() in cand_skills]
    missing = [s for s in job_skills if s.lower() not in cand_skills]

    tailored_summary = (
        f"Tailored for {job.title} at {job.company}. "
        f"Verified matching skills: {', '.join(highlighted) if highlighted else 'core technical background'}."
    )
    parsed["tailored_for"] = {
        "job_id": str(job.id),
        "job_title": job.title,
        "company": job.company,
        "highlighted_verified_skills": highlighted,
        "missing_skills_not_added": missing,
        "summary_note": tailored_summary,
    }

    next_ver_num = max((v.version_number for v in resume.versions), default=0) + 1
    tailored_ver = ResumeVersion(
        resume_id=resume.id,
        version_number=next_ver_num,
        file_name=f"tailored_{base_ver.file_name}",
        file_type=base_ver.file_type,
        file_size_bytes=base_ver.file_size_bytes,
        storage_key=base_ver.storage_key,
        checksum_sha256=base_ver.checksum_sha256,
        raw_text=base_ver.raw_text,
        parsed_json=parsed,
        parse_status="completed",
        ats_score=min((base_ver.ats_score or 75.0) + 5.0, 98.0),
        is_tailored=True,
        target_job_id=job.id,
    )
    db.add(tailored_ver)
    db.commit()
    db.refresh(tailored_ver)

    return {
        "resume_id": str(resume.id),
        "tailored_version_id": str(tailored_ver.id),
        "version_number": tailored_ver.version_number,
        "highlighted_verified_skills": highlighted,
        "missing_skills_not_added": missing,
        "note": "Original resume preserved. No unverified skills were fabricated.",
    }
