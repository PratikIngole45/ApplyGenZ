import uuid
from datetime import datetime, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session, joinedload, selectinload

from app.core.cache import get_cached_json, invalidate_prefix, set_cached_json
from app.core.config import settings
from app.core.database import get_db
from app.core.rate_limit import SlidingWindowRateLimiter
from app.models.domain import CareerDomain, JobPreference, UserCareerDomain
from app.models.job import (
    Job,
    JobClassification,
    JobMatch,
    JobSkill,
    JobSource,
    SourceCapability,
)
from app.models.user import Skill, User, UserProfile, UserSkill, WorkExperience
from app.modules.auth.dependencies import get_current_user
from app.modules.classification.service import classify_job_text, seed_career_domains
from app.modules.job_sources.adapters import ADAPTER_REGISTRY, LIVE_ADAPTER_KEYS
from app.modules.job_sources.registry import SOURCE_META_BY_KEY, seed_all_universal_sources
from app.modules.relevance.engine import (
    compute_stage2_match,
    evaluate_stage1_relevance,
    extract_required_experience_years,
    is_job_expired_or_closed,
)

router = APIRouter(prefix="/jobs", tags=["Jobs & Relevance"])


def sync_source_jobs(db: Session, adapter_key: str) -> dict:
    if adapter_key == "mock_dev" and settings.ENV != "test":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Mock adapter is restricted to automated tests only")

    if adapter_key == "all":
        summary = []
        total_inserted = 0
        for key in LIVE_ADAPTER_KEYS:
            res = sync_source_jobs(db, key)
            summary.append(res)
            total_inserted += res["inserted"]
        return {"source": "all", "inserted": total_inserted, "details": summary}

    adapter = ADAPTER_REGISTRY.get(adapter_key)
    if not adapter:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Unknown adapter: {adapter_key}")

    domains_map = seed_career_domains(db)
    source = db.query(JobSource).filter(JobSource.adapter_key == adapter_key).first()
    if not source:
        source = JobSource(name=adapter.source_name, adapter_key=adapter_key, is_enabled=True)
        db.add(source)
        db.flush()
        db.add(
            SourceCapability(
                source_id=source.id,
                job_discovery_authorized=adapter.job_discovery_authorized,
                job_details_authorized=adapter.job_discovery_authorized,
                direct_apply_authorized=adapter.direct_apply_authorized,
                assisted_apply_supported=adapter.assisted_apply_supported,
            )
        )
        db.flush()

    fetched = adapter.fetch_jobs(limit=100)
    inserted = 0
    deduplicated = 0

    for nj in fetched:
        dup = (
            db.query(Job)
            .filter(
                ((Job.source_id == source.id) & (Job.external_job_id == nj.external_job_id))
                | (Job.normalized_url == nj.normalized_url)
                | (Job.content_fingerprint == nj.content_fingerprint)
            )
            .first()
        )
        if dup:
            deduplicated += 1
            continue
        if is_job_expired_or_closed(nj.title, nj.description):
            continue

        req_exp = nj.experience_min_years or extract_required_experience_years(nj.title, nj.description)
        job = Job(
            source_id=source.id,
            external_job_id=nj.external_job_id,
            normalized_url=nj.normalized_url,
            content_fingerprint=nj.content_fingerprint,
            title=nj.title,
            company=nj.company,
            description=nj.description,
            experience_min_years=req_exp,
            employment_type=nj.employment_type,
            salary_min=nj.salary_min,
            salary_max=nj.salary_max,
            location=nj.location,
            work_mode=nj.work_mode,
            original_url=nj.original_url,
            application_method=nj.application_method,
            posted_at=nj.posted_at,
        )
        db.add(job)
        db.flush()

        for sk_name in nj.required_skills:
            norm = sk_name.strip().lower()
            sk = db.query(Skill).filter(Skill.normalized_name == norm).first()
            if not sk:
                sk = Skill(name=sk_name.strip(), normalized_name=norm, category="technical")
                db.add(sk)
                db.flush()
            db.add(JobSkill(job_id=job.id, skill_id=sk.id, requirement_type="required"))

        dom_slug, conf, c_status, expl = classify_job_text(nj.title, nj.description, nj.required_skills)
        dom_id = domains_map[dom_slug].id if dom_slug and dom_slug in domains_map else None
        db.add(
            JobClassification(
                job_id=job.id,
                domain_id=dom_id,
                confidence_score=conf,
                classification_status=c_status,
                explanation=expl,
            )
        )
        inserted += 1

    source.last_sync_at = datetime.now(timezone.utc)
    source.last_sync_status = "success"
    db.commit()
    invalidate_prefix("sources:")
    invalidate_prefix("feed:")
    return {"source": adapter_key, "inserted": inserted, "deduplicated": deduplicated}


def _recompute_matches_for_user(db: Session, user: User) -> List[JobMatch]:
    user_domains = (
        db.query(UserCareerDomain)
        .options(joinedload(UserCareerDomain.domain))
        .filter(UserCareerDomain.user_id == user.id)
        .all()
    )
    cand_slugs = [ud.domain.slug for ud in user_domains if ud.domain]
    primary_slug = next((ud.domain.slug for ud in user_domains if ud.is_primary and ud.domain), cand_slugs[0] if cand_slugs else None)

    prefs = db.query(JobPreference).filter(JobPreference.user_id == user.id).first()
    pref_dict = {
        "work_modes": prefs.work_modes if prefs else [],
        "employment_types": prefs.employment_types if prefs else [],
        "preferred_titles": prefs.preferred_titles if prefs else [],
        "excluded_industries": prefs.excluded_industries if prefs else [],
    }
    user_skill_rows = (
        db.query(UserSkill)
        .options(joinedload(UserSkill.skill))
        .filter(UserSkill.user_id == user.id)
        .all()
    )
    user_skills = [us.skill.name for us in user_skill_rows if us.skill]
    profile = db.query(UserProfile).filter(UserProfile.user_id == user.id).first()
    cand_text = f"{profile.headline or ''} {profile.summary or ''} {' '.join(user_skills)}" if profile else " ".join(user_skills)

    # Calculate candidate's full-time work experience in years (0.0 for freshers/students)
    candidate_exp_years = 0.0
    exps = db.query(WorkExperience).filter(WorkExperience.user_id == user.id).all()
    for ex in exps:
        if (ex.employment_type or "").lower() == "internship":
            continue
        if ex.start_date:
            end_d = ex.end_date or datetime.now(timezone.utc).date()
            candidate_exp_years += max(0.0, (end_d - ex.start_date).days / 365.25)
    candidate_exp_years = round(candidate_exp_years, 1)

    # Batch-load domains, existing matches, and active jobs with relations to eliminate N+1 queries
    domain_slug_by_id = {dom.id: dom.slug for dom in db.query(CareerDomain).all()}
    existing_matches_by_job = {
        m.job_id: m for m in db.query(JobMatch).filter(JobMatch.user_id == user.id).all()
    }
    jobs = (
        db.query(Job)
        .options(
            selectinload(Job.classifications),
            selectinload(Job.skills).joinedload(JobSkill.skill),
        )
        .filter(Job.status == "active")
        .all()
    )
    results: List[JobMatch] = []

    for job in jobs:
        cls = job.classifications[0] if job.classifications else None
        job_dom_slug = domain_slug_by_id.get(cls.domain_id) if cls and cls.domain_id else None
        c_status = cls.classification_status if cls else "unclassified"

        passed, exclusion_reason = evaluate_stage1_relevance(
            candidate_domain_slugs=cand_slugs,
            primary_domain_slug=primary_slug,
            excluded_industries=pref_dict["excluded_industries"],
            job_title=job.title,
            job_description=job.description,
            job_domain_slug=job_dom_slug,
            job_classification_status=c_status,
            candidate_exp_years=candidate_exp_years,
            job_exp_min_years=job.experience_min_years or 0.0,
            application_deadline=job.application_deadline,
        )

        match = existing_matches_by_job.get(job.id)
        if not match:
            match = JobMatch(user_id=user.id, job_id=job.id)
            db.add(match)

        match.stage1_passed = passed
        match.exclusion_reason = exclusion_reason

        if passed:
            job_skills = [js.skill.name for js in job.skills if js.skill]
            s2 = compute_stage2_match(
                candidate_skills=user_skills,
                candidate_text=cand_text,
                candidate_exp_years=candidate_exp_years,
                candidate_preferences=pref_dict,
                job_title=job.title,
                job_description=job.description,
                job_skills=job_skills,
                job_exp_min_years=job.experience_min_years or 0.0,
                job_work_mode=job.work_mode,
                job_employment_type=job.employment_type,
                job_location=job.location,
            )
            match.overall_score = s2["overall_score"]
            match.semantic_score = s2["semantic_score"]
            match.skill_score = s2["skill_score"]
            match.education_score = s2["education_score"]
            match.experience_score = s2["experience_score"]
            match.preference_score = s2["preference_score"]
            match.matching_skills = s2["matching_skills"]
            match.missing_skills = s2["missing_skills"]
            match.explanation = s2["explanation"]
        else:
            match.overall_score = 0.0
            match.explanation = exclusion_reason

        results.append(match)

    db.commit()
    return results


_sync_limiter = SlidingWindowRateLimiter(max_requests=2, window_seconds=300)


@router.post("/sync")
def trigger_sync(
    adapter_key: str = Query(default="all"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.role != "admin" and settings.ENV != "test":
        _sync_limiter.check(f"sync:{current_user.id}")
    return sync_source_jobs(db, adapter_key)


@router.get("/sources")
def list_job_sources(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Seed and return all registered universal job sources with capability & integration status."""
    cache_key = "sources:all"
    cached = get_cached_json(cache_key)
    if cached is not None:
        return cached
    seed_all_universal_sources(db)
    has_adzuna = bool(settings.ADZUNA_APP_ID and settings.ADZUNA_APP_KEY)
    sources = db.query(JobSource).order_by(JobSource.is_enabled.desc(), JobSource.name.asc()).all()
    results = []
    for src in sources:
        meta = SOURCE_META_BY_KEY.get(src.adapter_key)
        cap = src.capability
        status_label = meta.integration_status if meta else (src.last_sync_status or "registered")
        if src.adapter_key == "adzuna_api":
            status_label = "fetching_jobs" if has_adzuna else "needs_api_key"
        results.append(
            {
                "id": str(src.id),
                "key": src.adapter_key,
                "name": src.name,
                "base_url": src.base_url or (meta.base_url if meta else None),
                "category": meta.category if meta else "other",
                "status": status_label,
                "is_enabled": src.is_enabled,
                "discovery": "Authorized API / Feed" if (cap and cap.job_discovery_authorized) else "External / Partner Auth Required",
                "apply_mode": "Direct API" if (cap and cap.direct_apply_authorized) else "Assisted / External Handoff",
                "last_sync_at": src.last_sync_at.isoformat() if src.last_sync_at else None,
                "access_needed": (cap.notes if cap else None) or (meta.notes if meta else None),
            }
        )
    set_cached_json(cache_key, results, ttl_seconds=300)
    return results


@router.get("/feed")
def get_job_feed(
    tab: str = Query(default="recommended"),
    q: Optional[str] = Query(default=None),
    work_mode: Optional[str] = Query(default=None),
    employment_type: Optional[str] = Query(default=None),
    min_score: float = Query(default=0.0, ge=0.0, le=100.0),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=50, ge=1, le=200),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _recompute_matches_for_user(db, current_user)

    query = (
        db.query(JobMatch, Job)
        .join(Job, JobMatch.job_id == Job.id)
        .filter(
            JobMatch.user_id == current_user.id,
            JobMatch.stage1_passed.is_(True),
            JobMatch.overall_score >= min_score,
            Job.status == "active",
            (Job.application_deadline.is_(None)) | (Job.application_deadline >= datetime.now(timezone.utc)),
        )
    )
    if tab == "saved":
        query = query.filter(JobMatch.is_saved.is_(True))
    if q:
        like = f"%{q.strip()}%"
        query = query.filter((Job.title.ilike(like)) | (Job.company.ilike(like)) | (Job.description.ilike(like)))
    if work_mode:
        query = query.filter(Job.work_mode == work_mode)
    if employment_type:
        query = query.filter(Job.employment_type == employment_type)

    if tab == "latest":
        query = query.order_by(Job.posted_at.desc())
    else:
        query = query.order_by(JobMatch.overall_score.desc())

    total = query.count()
    rows = query.offset((page - 1) * page_size).limit(page_size).all()
    source_name_by_id = {s.id: s.name for s in db.query(JobSource).all()}

    items = [
        {
            "id": str(job.id),
            "title": job.title,
            "company": job.company,
            "location": job.location,
            "work_mode": job.work_mode,
            "employment_type": job.employment_type,
            "salary_min": job.salary_min,
            "salary_max": job.salary_max,
            "salary_currency": job.salary_currency,
            "application_method": job.application_method,
            "original_url": job.original_url,
            "source_name": source_name_by_id.get(job.source_id, "Unknown"),
            "posted_at": job.posted_at.isoformat() if job.posted_at else None,
            "match_score": match.overall_score,
            "matching_skills": match.matching_skills,
            "missing_skills": match.missing_skills,
            "explanation": match.explanation,
            "is_saved": match.is_saved,
        }
        for match, job in rows
    ]
    return {
        "items": items,
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": max(1, (total + page_size - 1) // page_size),
    }


@router.get("/unclassified")
def get_unclassified_jobs(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = (
        db.query(Job, JobClassification)
        .join(JobClassification, Job.id == JobClassification.job_id)
        .filter(JobClassification.classification_status == "unclassified")
        .all()
    )
    return [
        {
            "id": str(job.id),
            "title": job.title,
            "company": job.company,
            "location": job.location,
            "confidence_score": cls.confidence_score,
            "explanation": cls.explanation,
        }
        for job, cls in rows
    ]


@router.get("/{job_id}")
def get_job_details(job_id: uuid.UUID, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    job = db.query(Job).filter(Job.id == job_id).first()
    if not job:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Job not found")
    match = db.query(JobMatch).filter(JobMatch.user_id == current_user.id, JobMatch.job_id == job.id).first()
    return {
        "id": str(job.id),
        "title": job.title,
        "company": job.company,
        "description": job.description,
        "location": job.location,
        "work_mode": job.work_mode,
        "employment_type": job.employment_type,
        "application_method": job.application_method,
        "original_url": job.original_url,
        "match_score": match.overall_score if match else None,
        "stage1_passed": match.stage1_passed if match else None,
        "matching_skills": match.matching_skills if match else [],
        "missing_skills": match.missing_skills if match else [],
        "explanation": match.explanation if match else None,
    }


@router.post("/{job_id}/save")
def toggle_save_job(job_id: uuid.UUID, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    match = db.query(JobMatch).filter(JobMatch.user_id == current_user.id, JobMatch.job_id == job_id).first()
    if not match:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Job match not found")
    match.is_saved = not match.is_saved
    db.commit()
    return {"job_id": str(job_id), "is_saved": match.is_saved}
