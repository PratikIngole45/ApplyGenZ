import uuid
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.job import Job, JobMatch
from app.models.resume import Resume
from app.models.user import User, UserSkill
from app.modules.auth.dependencies import get_current_user

router = APIRouter(prefix="/assistant", tags=["AI Career Assistant & Optimizer"])


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=2000)
    job_id: Optional[uuid.UUID] = None


class OptimizeResumeRequest(BaseModel):
    resume_id: uuid.UUID
    job_id: Optional[uuid.UUID] = None


@router.post("/chat")
def assistant_chat(
    payload: ChatRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    msg_lower = payload.message.lower()
    user_skills = [us.skill.name for us in db.query(UserSkill).filter(UserSkill.user_id == current_user.id).all() if us.skill]

    # Always obey Stage-1 relevance filtering
    relevant_matches = (
        db.query(JobMatch, Job)
        .join(Job, JobMatch.job_id == Job.id)
        .filter(JobMatch.user_id == current_user.id, JobMatch.stage1_passed.is_(True))
        .order_by(JobMatch.overall_score.desc())
        .all()
    )

    if payload.job_id:
        job = db.query(Job).filter(Job.id == payload.job_id).first()
        if not job:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Job not found")
        match = db.query(JobMatch).filter(JobMatch.user_id == current_user.id, JobMatch.job_id == job.id).first()
        matching = match.matching_skills if match else []
        missing = match.missing_skills if match else []
        if "interview" in msg_lower:
            return {
                "reply": f"Interview preparation for {job.title} at {job.company}: Focus on your verified skills ({', '.join(matching[:4]) or 'core fundamentals'}) and review {', '.join(missing[:3]) or 'system design & projects'}.",
                "suggested_jobs": [],
                "missing_skills": missing,
            }
        return {
            "reply": f"{job.title} at {job.company} has a {match.overall_score if match else 0}% match. Matching skills: {', '.join(matching) or 'None'}. Missing skills to highlight or learn: {', '.join(missing) or 'None'}.",
            "suggested_jobs": [],
            "missing_skills": missing,
        }

    filtered = []
    for m, j in relevant_matches:
        if "remote" in msg_lower and j.work_mode != "remote":
            continue
        if "intern" in msg_lower and j.employment_type != "internship":
            continue
        if "python" in msg_lower and "python" not in (j.title + " " + j.description).lower():
            continue
        filtered.append(
            {
                "id": str(j.id),
                "title": j.title,
                "company": j.company,
                "work_mode": j.work_mode,
                "employment_type": j.employment_type,
                "match_score": m.overall_score,
            }
        )

    return {
        "reply": f"Based on your verified skills ({', '.join(user_skills[:6]) or 'your profile'}) and Stage-1 domain filter, I found {len(filtered)} relevant opportunities.",
        "suggested_jobs": filtered[:5],
        "missing_skills": [],
    }


@router.post("/optimize-resume")
def optimize_resume(
    payload: OptimizeResumeRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    resume = db.query(Resume).filter(Resume.id == payload.resume_id, Resume.user_id == current_user.id, Resume.deleted_at.is_(None)).first()
    if not resume or not resume.versions:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Resume not found")

    version = resume.versions[0]
    parsed = version.parsed_json or {}
    resume_skills = {s["name"].lower() for s in parsed.get("skills", [])}

    missing_keywords = []
    if payload.job_id:
        job = db.query(Job).filter(Job.id == payload.job_id).first()
        if job:
            job_skills = [js.skill.name for js in job.skills if js.skill]
            missing_keywords = [s for s in job_skills if s.lower() not in resume_skills]

    suggestions = []
    if not parsed.get("personal", {}).get("github_url"):
        suggestions.append("Add your GitHub profile URL for technical roles.")
    if not parsed.get("personal", {}).get("linkedin_url"):
        suggestions.append("Add your LinkedIn URL.")
    if missing_keywords:
        suggestions.append(
            f"Target role mentions {', '.join(missing_keywords)}. Only add these if you genuinely have hands-on experience with them—never fabricate skills."
        )
    if not suggestions:
        suggestions.append("Your resume structure and keyword coverage look strong for ATS parsing.")

    return {
        "resume_id": str(resume.id),
        "ats_score": version.ats_score or 78.0,
        "missing_keywords": missing_keywords,
        "suggestions": suggestions,
        "tailoring_note": "Original resume preserved. Tailored suggestions never fabricate skills, education, or experience.",
    }
