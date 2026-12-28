import uuid
from datetime import datetime, timezone
from typing import List, Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.application import Application, ApplicationAnswer, ApplicationEvent
from app.models.job import Job, JobMatch
from app.models.resume import Resume
from app.models.system import Notification
from app.models.user import Education, Project, User, UserProfile, UserSkill, WorkExperience
from app.modules.auth.dependencies import get_current_user

router = APIRouter(prefix="/applications", tags=["Applications & Form Mapping"])


class PrepareApplicationRequest(BaseModel):
    job_id: uuid.UUID


class SubmitApplicationRequest(BaseModel):
    job_id: uuid.UUID
    resume_version_id: Optional[uuid.UUID] = None
    idempotency_key: str = Field(min_length=4, max_length=128)
    confirm_submission: bool = True
    notes: Optional[str] = None


class UpdateApplicationRequest(BaseModel):
    status: Optional[
        Literal[
            "draft",
            "pending",
            "submitted",
            "awaiting_user_action",
            "under_review",
            "interview_scheduled",
            "rejected",
            "selected",
            "withdrawn",
            "failed",
        ]
    ] = None
    notes: Optional[str] = Field(default=None, max_length=2000)
    interview_at: Optional[datetime] = None


class ReusableAnswerItem(BaseModel):
    question_key: str
    question_text: str
    answer_text: str
    is_approved: bool = True


def build_application_mapping(db: Session, user: User, job: Job) -> dict:
    profile = db.query(UserProfile).filter(UserProfile.user_id == user.id).first()
    edu = db.query(Education).filter(Education.user_id == user.id).first()
    skills = [us.skill.name for us in db.query(UserSkill).filter(UserSkill.user_id == user.id).all() if us.skill]
    projects = db.query(Project).filter(Project.user_id == user.id).all()
    exps = db.query(WorkExperience).filter(WorkExperience.user_id == user.id).all()
    primary_resume = db.query(Resume).filter(Resume.user_id == user.id, Resume.is_primary.is_(True), Resume.deleted_at.is_(None)).first()

    is_validated = bool(profile and profile.is_validated)
    fields = [
        {"key": "full_name", "label": "Full Name", "value": profile.full_name if profile else None, "source": "profile", "confidence": 1.0 if (is_validated and profile and profile.full_name) else 0.7 if (profile and profile.full_name) else 0.0, "needs_review": not (is_validated and profile and profile.full_name)},
        {"key": "email", "label": "Email", "value": user.email, "source": "profile", "confidence": 1.0, "needs_review": False},
        {"key": "phone", "label": "Phone", "value": profile.phone if profile else None, "source": "profile", "confidence": 1.0 if (is_validated and profile and profile.phone) else 0.7 if (profile and profile.phone) else 0.0, "needs_review": not (is_validated and profile and profile.phone)},
        {"key": "location", "label": "Location", "value": profile.location if profile else None, "source": "profile", "confidence": 1.0 if (is_validated and profile and profile.location) else 0.0, "needs_review": not (profile and profile.location)},
        {"key": "degree", "label": "Degree", "value": edu.degree if edu else None, "source": "education", "confidence": 0.95 if (edu and (is_validated or edu.is_verified)) else 0.7 if edu else 0.0, "needs_review": edu is None or not (is_validated or edu.is_verified)},
        {"key": "branch", "label": "Branch / Major", "value": edu.branch if edu else None, "source": "education", "confidence": 0.95 if (edu and edu.branch) else 0.0, "needs_review": not (edu and edu.branch)},
        {"key": "college", "label": "College / University", "value": edu.college if edu else None, "source": "education", "confidence": 0.95 if (edu and edu.college) else 0.0, "needs_review": not (edu and edu.college)},
        {"key": "graduation_year", "label": "Graduation Year", "value": edu.graduation_year if edu else None, "source": "education", "confidence": 0.95 if (edu and edu.graduation_year) else 0.0, "needs_review": not (edu and edu.graduation_year)},
        {"key": "cgpa", "label": "CGPA", "value": edu.cgpa if edu else None, "source": "education", "confidence": 0.95 if (edu and edu.cgpa) else 0.0, "needs_review": not (edu and edu.cgpa)},
        {"key": "linkedin_url", "label": "LinkedIn", "value": profile.linkedin_url if profile else None, "source": "profile", "confidence": 1.0 if (profile and profile.linkedin_url) else 0.0, "needs_review": not (profile and profile.linkedin_url)},
        {"key": "github_url", "label": "GitHub", "value": profile.github_url if profile else None, "source": "profile", "confidence": 1.0 if (profile and profile.github_url) else 0.0, "needs_review": not (profile and profile.github_url)},
        {"key": "skills", "label": "Verified Skills", "value": skills, "source": "resume", "confidence": 0.95 if skills else 0.0, "needs_review": len(skills) == 0},
        {"key": "projects_count", "label": "Verified Projects", "value": len(projects), "source": "resume", "confidence": 1.0, "needs_review": False},
        {"key": "experience_count", "label": "Work Experience", "value": len(exps), "source": "profile", "confidence": 1.0, "needs_review": False},
    ]

    why_fit = (
        f"My verified skills in {', '.join(skills[:5])} align with {job.title} at {job.company}."
        if skills
        else ""
    )
    custom_questions = [
        {
            "question_key": "why_fit",
            "question_text": f"Why are you a good fit for {job.title}?",
            "draft_answer": why_fit,
            "confidence": 0.85 if why_fit else 0.0,
            "needs_review": True,
        }
    ]
    missing_required = [f["label"] for f in fields if f["key"] in ("full_name", "email", "phone") and not f["value"]]
    if not is_validated:
        missing_required.append("Profile Validation Confirmation")

    return {
        "job_id": str(job.id),
        "application_mode": job.application_method,
        "is_profile_validated": is_validated,
        "resume_version_id": str(primary_resume.primary_version_id) if primary_resume and primary_resume.primary_version_id else None,
        "mapped_fields": fields,
        "missing_required": missing_required,
        "custom_questions": custom_questions,
    }


@router.post("/prepare")
def prepare_application(
    payload: PrepareApplicationRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    job = db.query(Job).filter(Job.id == payload.job_id).first()
    if not job:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Job not found")
    return build_application_mapping(db, current_user, job)


@router.post("", status_code=status.HTTP_201_CREATED)
def submit_application(
    payload: SubmitApplicationRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    existing_idem = db.query(Application).filter(Application.idempotency_key == payload.idempotency_key).first()
    if existing_idem:
        return {"id": str(existing_idem.id), "status": existing_idem.status, "application_mode": existing_idem.application_mode, "deduplicated": True}

    existing_job = db.query(Application).filter(Application.user_id == current_user.id, Application.job_id == payload.job_id).first()
    if existing_job:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Already applied or tracked for this job")

    job = db.query(Job).filter(Job.id == payload.job_id).first()
    if not job:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Job not found")

    mode = job.application_method
    # Only Direct Apply with explicit confirmation marks as submitted; Assisted/External never claim submission!
    if mode == "direct" and payload.confirm_submission:
        app_status = "submitted"
        submitted_at = datetime.now(timezone.utc)
        msg = "Submitted via authorized Direct Apply channel"
    else:
        app_status = "awaiting_user_action"
        submitted_at = None
        msg = f"Prepared for {mode.title()} Apply; awaiting user completion on target portal"

    application = Application(
        user_id=current_user.id,
        job_id=job.id,
        resume_version_id=payload.resume_version_id,
        application_mode=mode,
        status=app_status,
        idempotency_key=payload.idempotency_key,
        submitted_at=submitted_at,
        notes=payload.notes,
    )
    db.add(application)
    db.flush()

    db.add(
        ApplicationEvent(
            application_id=application.id,
            event_type="created",
            new_status=app_status,
            message=msg,
        )
    )
    db.add(
        Notification(
            user_id=current_user.id,
            type="application_update",
            title=f"{job.title} — {app_status.replace('_', ' ').title()}",
            body=msg,
            action_url=f"/applications",
        )
    )
    db.commit()
    return {
        "id": str(application.id),
        "job_id": str(job.id),
        "application_mode": mode,
        "status": app_status,
        "submitted_at": submitted_at.isoformat() if submitted_at else None,
        "original_url": job.original_url,
    }


@router.get("")
def list_applications(
    status_filter: Optional[str] = Query(default=None, alias="status"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(Application, Job).join(Job, Application.job_id == Job.id).filter(Application.user_id == current_user.id)
    if status_filter:
        q = q.filter(Application.status == status_filter)
    rows = q.order_by(Application.created_at.desc()).all()

    all_apps = db.query(Application).filter(Application.user_id == current_user.id).all()
    summary = {
        "total": len(all_apps),
        "submitted": sum(1 for a in all_apps if a.status == "submitted"),
        "awaiting_user_action": sum(1 for a in all_apps if a.status == "awaiting_user_action"),
        "interview_scheduled": sum(1 for a in all_apps if a.status == "interview_scheduled"),
        "rejected": sum(1 for a in all_apps if a.status == "rejected"),
        "selected": sum(1 for a in all_apps if a.status == "selected"),
    }

    return {
        "summary": summary,
        "items": [
            {
                "id": str(app.id),
                "job_id": str(job.id),
                "job_title": job.title,
                "company": job.company,
                "original_url": job.original_url,
                "application_mode": app.application_mode,
                "status": app.status,
                "submitted_at": app.submitted_at.isoformat() if app.submitted_at else None,
                "interview_at": app.interview_at.isoformat() if app.interview_at else None,
                "notes": app.notes,
                "created_at": app.created_at.isoformat(),
            }
            for app, job in rows
        ],
    }


@router.patch("/{application_id}")
def update_application(
    application_id: uuid.UUID,
    payload: UpdateApplicationRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    app_obj = db.query(Application).filter(Application.id == application_id, Application.user_id == current_user.id).first()
    if not app_obj:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Application not found")

    old_status = app_obj.status
    if payload.status is not None:
        app_obj.status = payload.status
    if payload.notes is not None:
        app_obj.notes = payload.notes
    if payload.interview_at is not None:
        app_obj.interview_at = payload.interview_at

    if payload.status and payload.status != old_status:
        db.add(
            ApplicationEvent(
                application_id=app_obj.id,
                event_type="status_updated",
                old_status=old_status,
                new_status=payload.status,
                message="Updated by user",
            )
        )
    db.commit()
    return {"id": str(app_obj.id), "status": app_obj.status, "notes": app_obj.notes}


@router.get("/answers/reusable")
def list_reusable_answers(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.query(ApplicationAnswer).filter(ApplicationAnswer.user_id == current_user.id, ApplicationAnswer.is_reusable.is_(True)).all()
    return [
        {"id": str(r.id), "question_key": r.question_key, "question_text": r.question_text, "answer_text": r.answer_text, "is_approved": r.is_approved}
        for r in rows
    ]


@router.put("/answers/reusable")
def save_reusable_answer(
    payload: ReusableAnswerItem,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ans = db.query(ApplicationAnswer).filter(ApplicationAnswer.user_id == current_user.id, ApplicationAnswer.question_key == payload.question_key).first()
    if not ans:
        ans = ApplicationAnswer(
            user_id=current_user.id,
            question_key=payload.question_key,
            question_text=payload.question_text,
            answer_text=payload.answer_text,
            source="user_saved",
            is_reusable=True,
            is_approved=payload.is_approved,
        )
        db.add(ans)
    else:
        ans.question_text = payload.question_text
        ans.answer_text = payload.answer_text
        ans.is_approved = payload.is_approved
    db.commit()
    return {"id": str(ans.id), "question_key": ans.question_key}
