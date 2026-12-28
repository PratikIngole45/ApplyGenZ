import uuid
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.application import Application, ApplicationBatch
from app.models.domain import CareerDomain
from app.models.job import Job, JobClassification, JobSource
from app.models.system import AuditLog
from app.models.user import User
from app.modules.auth.dependencies import require_admin

router = APIRouter(prefix="/admin", tags=["Administration"])


class ClassifyOverrideRequest(BaseModel):
    domain_slug: str


@router.get("/overview")
def admin_overview(admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    from app.modules.job_sources.registry import seed_all_universal_sources

    seed_all_universal_sources(db)
    return {
        "total_users": db.query(User).filter(User.deleted_at.is_(None)).count(),
        "total_jobs": db.query(Job).count(),
        "unclassified_jobs": db.query(JobClassification).filter(JobClassification.classification_status == "unclassified").count(),
        "total_applications": db.query(Application).count(),
        "total_batches": db.query(ApplicationBatch).count(),
        "sources": [
            {
                "id": str(s.id),
                "name": s.name,
                "adapter_key": s.adapter_key,
                "base_url": s.base_url,
                "is_enabled": s.is_enabled,
                "last_sync_status": s.last_sync_status,
                "last_sync_at": s.last_sync_at.isoformat() if s.last_sync_at else None,
            }
            for s in db.query(JobSource).order_by(JobSource.is_enabled.desc(), JobSource.name.asc()).all()
        ],
    }


@router.post("/sources/{source_id}/toggle")
def toggle_source(source_id: uuid.UUID, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    src = db.query(JobSource).filter(JobSource.id == source_id).first()
    if not src:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Source not found")
    src.is_enabled = not src.is_enabled
    db.add(
        AuditLog(
            actor_user_id=admin.id,
            action="admin.source_toggle",
            resource_type="job_source",
            resource_id=str(source_id),
            metadata_json={"is_enabled": src.is_enabled},
        )
    )
    db.commit()
    return {"id": str(src.id), "name": src.name, "is_enabled": src.is_enabled}


@router.post("/jobs/{job_id}/classify")
def override_job_classification(
    job_id: uuid.UUID,
    payload: ClassifyOverrideRequest,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    dom = db.query(CareerDomain).filter(CareerDomain.slug == payload.domain_slug).first()
    if not dom:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Domain not found")
    cls = db.query(JobClassification).filter(JobClassification.job_id == job_id).first()
    if not cls:
        cls = JobClassification(job_id=job_id)
        db.add(cls)
    cls.domain_id = dom.id
    cls.confidence_score = 1.0
    cls.classification_status = "admin_verified"
    cls.reviewed_by = admin.id
    db.add(
        AuditLog(
            actor_user_id=admin.id,
            action="admin.job_classify_override",
            resource_type="job",
            resource_id=str(job_id),
            metadata_json={"domain_slug": payload.domain_slug},
        )
    )
    db.commit()
    return {"job_id": str(job_id), "domain_slug": payload.domain_slug, "status": "admin_verified"}


@router.get("/audit-logs")
def list_audit_logs(admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    logs = db.query(AuditLog).order_by(AuditLog.created_at.desc()).limit(100).all()
    return [
        {
            "id": str(l.id),
            "actor_user_id": str(l.actor_user_id) if l.actor_user_id else None,
            "action": l.action,
            "resource_type": l.resource_type,
            "resource_id": l.resource_id,
            "created_at": l.created_at.isoformat(),
        }
        for l in logs
    ]
