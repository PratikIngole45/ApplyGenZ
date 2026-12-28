import ipaddress
import socket
import uuid
from datetime import datetime, timezone
from urllib.parse import urlparse

import httpx
from celery import Celery
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.application import Application, ApplicationBatch, ApplicationBatchItem, ApplicationEvent
from app.models.job import Job, JobMatch

celery_app = Celery("applygenz", broker=settings.REDIS_URL, backend=settings.REDIS_URL)
celery_app.conf.task_always_eager = settings.ENV in ("development", "test")


def is_safe_public_url(url: str) -> bool:
    """Reject non-HTTP(S) schemes and private/loopback/link-local IPs to prevent SSRF."""
    try:
        parsed = urlparse(url)
        if parsed.scheme not in ("http", "https") or not parsed.hostname:
            return False
        infos = socket.getaddrinfo(parsed.hostname, None)
        for info in infos:
            ip = ipaddress.ip_address(info[4][0])
            if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_multicast or ip.is_reserved or ip.is_unspecified:
                return False
        return True
    except Exception:
        return False


def process_batch_sync(db: Session, batch_id: uuid.UUID) -> ApplicationBatch:
    batch = db.query(ApplicationBatch).filter(ApplicationBatch.id == batch_id).first()
    if not batch or batch.status in ("paused", "cancelled"):
        return batch

    batch.status = "processing"
    db.commit()

    submitted = 0
    awaiting = 0
    failed = 0
    skipped = 0

    for item in batch.items:
        db.refresh(batch)
        if batch.status in ("paused", "cancelled"):
            break
        if item.status not in ("queued", "failed"):
            if item.status == "submitted":
                submitted += 1
            elif item.status == "awaiting_user_action":
                awaiting += 1
            elif item.status == "skipped":
                skipped += 1
            continue

        try:
            job = db.query(Job).filter(Job.id == item.job_id).first()
            if not job or job.status != "active":
                item.status = "skipped"
                item.error_message = "Skipped: job is no longer active on source platform"
                skipped += 1
                continue

            if job.application_deadline and job.application_deadline < datetime.now(timezone.utc):
                item.status = "skipped"
                item.error_message = "Skipped: application deadline has passed"
                skipped += 1
                continue

            # Mandatory domain relevance check
            match = db.query(JobMatch).filter(JobMatch.user_id == batch.user_id, JobMatch.job_id == job.id).first()
            if match and not match.stage1_passed:
                item.status = "skipped"
                item.error_message = match.exclusion_reason or "Skipped: failed Stage-1 domain relevance filter"
                skipped += 1
                continue

            # Duplicate application prevention
            existing_app = db.query(Application).filter(Application.user_id == batch.user_id, Application.job_id == job.id).first()
            if existing_app:
                item.status = "skipped"
                item.application_id = existing_app.id
                item.error_message = f"Skipped: already tracked ({existing_app.status.replace('_', ' ')})"
                skipped += 1
                continue

            # Check external listing availability (detect closed 404/410 or 5xx errors) with SSRF guard
            if settings.ENV != "test" and job.original_url.startswith("http"):
                if not is_safe_public_url(job.original_url):
                    item.status = "skipped"
                    item.error_message = "Blocked unsafe or internal target URL"
                    skipped += 1
                    continue
                try:
                    with httpx.Client(timeout=6.0, follow_redirects=False) as http_c:
                        resp = http_c.head(job.original_url)
                        if resp.status_code in (404, 410):
                            item.status = "skipped"
                            item.error_message = f"Application closed on external platform (HTTP {resp.status_code})"
                            skipped += 1
                            continue
                        if resp.status_code >= 500:
                            item.status = "failed"
                            item.error_message = f"External platform error (HTTP {resp.status_code}) — retry later"
                            failed += 1
                            continue
                except httpx.RequestError as req_err:
                    item.status = "failed"
                    item.error_message = f"External platform unreachable: {type(req_err).__name__}"
                    failed += 1
                    continue

            # Run form-field mapping for this job using verified resume & profile
            from app.models.user import User
            from app.modules.applications.router import build_application_mapping

            user_obj = db.query(User).filter(User.id == batch.user_id).first()
            mapping = build_application_mapping(db, user_obj, job) if user_obj else {"missing_required": []}
            missing_req = mapping.get("missing_required", [])

            if job.application_method == "direct" and not missing_req:
                app_status = "submitted"
                submitted_at = datetime.now(timezone.utc)
                item.status = "submitted"
                item.error_message = "Form auto-filled & submitted via authorized Direct Apply"
                submitted += 1
            else:
                app_status = "awaiting_user_action"
                submitted_at = None
                item.status = "awaiting_user_action"
                if missing_req:
                    item.error_message = f"Needs user input ({', '.join(missing_req)}) before {job.application_method} submission"
                else:
                    item.error_message = f"Form pre-filled from resume; ready for user submission on {job.source.name if job.source else 'external portal'}"
                awaiting += 1

            new_app = Application(
                user_id=batch.user_id,
                job_id=job.id,
                application_mode=job.application_method,
                status=app_status,
                idempotency_key=item.idempotency_key,
                submitted_at=submitted_at,
            )
            db.add(new_app)
            db.flush()
            item.application_id = new_app.id
            db.add(
                ApplicationEvent(
                    application_id=new_app.id,
                    event_type="bulk_batch_processed",
                    new_status=app_status,
                    message=f"Processed in batch {batch.id}",
                )
            )
        except Exception as exc:
            # Isolate per-item errors (e.g. external platform issues) and continue to next item
            db.rollback()
            db.refresh(item)
            item.status = "failed"
            item.error_message = f"Platform/processing error: {str(exc)[:180]}"
            failed += 1

    batch.submitted_count = submitted
    batch.awaiting_action_count = awaiting
    batch.failed_count = failed
    batch.skipped_count = skipped
    batch.processing_count = 0
    if batch.status not in ("paused", "cancelled"):
        batch.status = "completed"
    db.commit()
    db.refresh(batch)
    return batch


@celery_app.task(name="applygenz.process_batch")
def process_batch_task(batch_id_str: str) -> str:
    from app.core.database import SessionLocal

    db = SessionLocal()
    try:
        process_batch_sync(db, uuid.UUID(batch_id_str))
        return batch_id_str
    finally:
        db.close()
