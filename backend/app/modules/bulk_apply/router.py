import uuid
from datetime import datetime, timezone
from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.models.application import Application, ApplicationBatch, ApplicationBatchItem
from app.models.job import Job
from app.models.user import User
from app.modules.auth.dependencies import get_current_user
from app.modules.bulk_apply.worker import process_batch_sync, process_batch_task

router = APIRouter(prefix="/batches", tags=["Bulk Auto-Application"])


class CreateBatchRequest(BaseModel):
    job_ids: List[uuid.UUID] = Field(min_length=1, max_length=30)
    authorized: bool = True


class CompleteBatchItemRequest(BaseModel):
    status: str = Field(pattern="^(submitted|skipped|failed)$")
    note: str = ""


def _serialize_batch(batch: ApplicationBatch, db: Session) -> dict:
    job_ids = [it.job_id for it in batch.items]
    jobs_map = {j.id: j for j in db.query(Job).filter(Job.id.in_(job_ids)).all()} if job_ids else {}
    return {
        "id": str(batch.id),
        "status": batch.status,
        "total_count": batch.total_count,
        "submitted_count": batch.submitted_count,
        "awaiting_action_count": batch.awaiting_action_count,
        "processing_count": batch.processing_count,
        "failed_count": batch.failed_count,
        "skipped_count": batch.skipped_count,
        "created_at": batch.created_at.isoformat(),
        "items": [
            {
                "id": str(it.id),
                "job_id": str(it.job_id),
                "job_title": jobs_map[it.job_id].title if it.job_id in jobs_map else f"Job {str(it.job_id)[:8]}",
                "company": jobs_map[it.job_id].company if it.job_id in jobs_map else "",
                "original_url": jobs_map[it.job_id].original_url if it.job_id in jobs_map else "",
                "application_mode": jobs_map[it.job_id].application_method if it.job_id in jobs_map else "external",
                "application_id": str(it.application_id) if it.application_id else None,
                "status": it.status,
                "error_message": it.error_message,
                "retry_count": it.retry_count,
            }
            for it in batch.items
        ],
    }


@router.post("", status_code=status.HTTP_202_ACCEPTED)
def create_batch(
    payload: CreateBatchRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not payload.authorized:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="User authorization required")
    unique_jobs = list(dict.fromkeys(payload.job_ids))
    if len(unique_jobs) > 30:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Maximum 30 jobs allowed per batch")

    batch = ApplicationBatch(user_id=current_user.id, status="queued", total_count=len(unique_jobs))
    db.add(batch)
    db.flush()

    for jid in unique_jobs:
        db.add(
            ApplicationBatchItem(
                batch_id=batch.id,
                job_id=jid,
                status="queued",
                idempotency_key=f"batch-{batch.id}-job-{jid}",
            )
        )
    db.commit()
    db.refresh(batch)

    if settings.ENV in ("development", "test"):
        batch = process_batch_sync(db, batch.id)
    else:
        process_batch_task.delay(str(batch.id))

    return _serialize_batch(batch, db)


@router.get("")
def list_batches(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    batches = db.query(ApplicationBatch).filter(ApplicationBatch.user_id == current_user.id).order_by(ApplicationBatch.created_at.desc()).all()
    return [_serialize_batch(b, db) for b in batches]


@router.get("/{batch_id}")
def get_batch(batch_id: uuid.UUID, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    batch = db.query(ApplicationBatch).filter(ApplicationBatch.id == batch_id, ApplicationBatch.user_id == current_user.id).first()
    if not batch:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Batch not found")
    return _serialize_batch(batch, db)


@router.post("/{batch_id}/pause")
def pause_batch(batch_id: uuid.UUID, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    batch = db.query(ApplicationBatch).filter(ApplicationBatch.id == batch_id, ApplicationBatch.user_id == current_user.id).first()
    if not batch:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Batch not found")
    batch.status = "paused"
    db.commit()
    return _serialize_batch(batch, db)


@router.post("/{batch_id}/resume")
def resume_batch(batch_id: uuid.UUID, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    batch = db.query(ApplicationBatch).filter(ApplicationBatch.id == batch_id, ApplicationBatch.user_id == current_user.id).first()
    if not batch:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Batch not found")
    batch.status = "queued"
    db.commit()
    if settings.ENV in ("development", "test"):
        batch = process_batch_sync(db, batch.id)
    else:
        process_batch_task.delay(str(batch.id))
    return _serialize_batch(batch, db)


@router.post("/{batch_id}/cancel")
def cancel_batch(batch_id: uuid.UUID, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    batch = db.query(ApplicationBatch).filter(ApplicationBatch.id == batch_id, ApplicationBatch.user_id == current_user.id).first()
    if not batch:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Batch not found")
    batch.status = "cancelled"
    db.commit()
    return _serialize_batch(batch, db)


@router.post("/{batch_id}/retry-failed")
def retry_failed(batch_id: uuid.UUID, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    batch = db.query(ApplicationBatch).filter(ApplicationBatch.id == batch_id, ApplicationBatch.user_id == current_user.id).first()
    if not batch:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Batch not found")
    for it in batch.items:
        if it.status == "failed":
            it.status = "queued"
            it.retry_count += 1
    batch.status = "queued"
    db.commit()
    if settings.ENV in ("development", "test"):
        batch = process_batch_sync(db, batch.id)
    else:
        process_batch_task.delay(str(batch.id))
    return _serialize_batch(batch, db)


@router.post("/{batch_id}/items/{item_id}/complete")
def complete_batch_item(
    batch_id: uuid.UUID,
    item_id: uuid.UUID,
    payload: CompleteBatchItemRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    batch = db.query(ApplicationBatch).filter(ApplicationBatch.id == batch_id, ApplicationBatch.user_id == current_user.id).first()
    if not batch:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Batch not found")

    item = db.query(ApplicationBatchItem).filter(ApplicationBatchItem.id == item_id, ApplicationBatchItem.batch_id == batch.id).first()
    if not item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Batch item not found")

    item.status = payload.status
    item.error_message = payload.note or (
        "Completed by user after guided form review" if payload.status == "submitted" else "Skipped by user"
    )
    if item.application_id:
        app_obj = db.query(Application).filter(Application.id == item.application_id).first()
        if app_obj:
            app_obj.status = "submitted" if payload.status == "submitted" else "withdrawn"
            if payload.status == "submitted":
                app_obj.submitted_at = datetime.now(timezone.utc)

    batch.submitted_count = sum(1 for i in batch.items if i.status == "submitted")
    batch.awaiting_action_count = sum(1 for i in batch.items if i.status == "awaiting_user_action")
    batch.failed_count = sum(1 for i in batch.items if i.status == "failed")
    batch.skipped_count = sum(1 for i in batch.items if i.status == "skipped")
    db.commit()
    db.refresh(batch)
    return _serialize_batch(batch, db)
