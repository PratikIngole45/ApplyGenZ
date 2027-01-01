import re
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

from app.modules.classification.taxonomy import CAREER_TAXONOMY

_EXP_RANGE_RE = re.compile(
    r"(?:minimum|min\.?|at least)?\s*(\d{1,2})\s*(?:\+|to|-|–)?\s*(?:\d{1,2})?\s*(?:years?|yrs?)\s*(?:of\s+)?(?:experience|exp)?",
    re.IGNORECASE,
)
_SENIOR_TITLE_RE = re.compile(r"\b(senior|sr\.?|staff|principal|architect|lead|manager|director|vp)\b", re.IGNORECASE)
_FRESHER_RE = re.compile(r"\b(fresher|entry[\s-]level|intern|internship|trainee|graduate|0[\s-]1\s*(?:yr|year))\b", re.IGNORECASE)
_CLOSED_RE = re.compile(
    r"\b(no longer accepting applications|job has expired|applications are closed|position has been filled|this job is closed)\b",
    re.IGNORECASE,
)


def extract_required_experience_years(job_title: str, job_description: str) -> float:
    """Extract minimum required years of experience from title/description (0.0 for fresher/intern)."""
    title_l = (job_title or "").lower()
    if _FRESHER_RE.search(title_l):
        return 0.0
    text = f"{job_title} {job_description[:1500]}"
    years: List[float] = []
    for m in _EXP_RANGE_RE.finditer(text):
        val = int(m.group(1))
        if 0 <= val <= 20:
            years.append(float(val))
    if years:
        return min(years) if 0.0 in years else max(min(years), 0.0)
    if _SENIOR_TITLE_RE.search(title_l):
        return 3.0
    return 0.0


def is_job_expired_or_closed(
    job_title: str,
    job_description: str,
    application_deadline: Optional[datetime] = None,
) -> bool:
    if application_deadline is not None:
        dl = application_deadline if application_deadline.tzinfo else application_deadline.replace(tzinfo=timezone.utc)
        if dl < datetime.now(timezone.utc):
            return True
    combined = f"{job_title} {job_description[:1200]}"
    return bool(_CLOSED_RE.search(combined))


def evaluate_stage1_relevance(
    candidate_domain_slugs: List[str],
    primary_domain_slug: Optional[str],
    excluded_industries: List[str],
    job_title: str,
    job_description: str,
    job_domain_slug: Optional[str],
    job_classification_status: str,
    candidate_exp_years: float = 0.0,
    job_exp_min_years: float = 0.0,
    application_deadline: Optional[datetime] = None,
) -> Tuple[bool, Optional[str]]:
    """
    Stage 1: Hard Relevance & Eligibility Filter.
    Never allows unclassified, out-of-domain, expired, or experience-ineligible jobs into the default feed.
    """
    if is_job_expired_or_closed(job_title, job_description, application_deadline):
        return False, "Excluded: job listing is expired or no longer accepting applications"

    if job_classification_status == "unclassified" or not job_domain_slug:
        return False, "Excluded: job classification confidence is too low (unclassified)"

    if candidate_domain_slugs and job_domain_slug not in candidate_domain_slugs:
        return False, f"Excluded: job domain '{job_domain_slug}' is outside candidate domains {candidate_domain_slugs}"

    effective_min_exp = max(job_exp_min_years or 0.0, extract_required_experience_years(job_title, job_description))
    if candidate_exp_years < 1.0 and effective_min_exp >= 2.0:
        return False, f"Excluded: requires {effective_min_exp:g}+ yrs experience; candidate is a fresher"
    if candidate_exp_years >= 1.0 and effective_min_exp > candidate_exp_years + 2.0:
        return False, f"Excluded: requires {effective_min_exp:g}+ yrs experience (candidate has {candidate_exp_years:g} yrs)"

    combined_lower = f"{job_title} {job_description}".lower()
    title_lower = job_title.lower()
    if primary_domain_slug and primary_domain_slug in CAREER_TAXONOMY:
        for ex_kw in CAREER_TAXONOMY[primary_domain_slug].excluded_keywords:
            if ex_kw in title_lower or (ex_kw in combined_lower and job_domain_slug != primary_domain_slug):
                return False, f"Excluded: matched excluded domain keyword '{ex_kw}'"

    for industry in excluded_industries or []:
        if industry.strip() and industry.strip().lower() in combined_lower:
            return False, f"Excluded: matches user-excluded industry '{industry}'"

    return True, None


def compute_stage2_match(
    candidate_skills: List[str],
    candidate_text: str,
    candidate_exp_years: float,
    candidate_preferences: Dict[str, Any],
    job_title: str,
    job_description: str,
    job_skills: List[str],
    job_exp_min_years: float,
    job_work_mode: str,
    job_employment_type: str,
    job_location: str,
) -> Dict[str, Any]:
    """
    Stage 2: Hybrid Compatibility Scoring (0-100) for Stage-1 eligible jobs.
    """
    cand_set = {s.strip().lower(): s.strip() for s in candidate_skills if s.strip()}
    job_set = {s.strip().lower(): s.strip() for s in job_skills if s.strip()}

    if job_set:
        matching = [job_set[k] for k in job_set if k in cand_set]
        missing = [job_set[k] for k in job_set if k not in cand_set]
        skill_score = round((len(matching) / len(job_set)) * 100.0, 1)
    else:
        matching = []
        missing = []
        skill_score = 70.0

    # Semantic TF-IDF cosine similarity
    semantic_score = 50.0
    job_text = f"{job_title} {job_description} {' '.join(job_skills)}".strip()
    if candidate_text.strip() and job_text:
        try:
            vec = TfidfVectorizer(stop_words="english", max_features=500)
            tfidf = vec.fit_transform([candidate_text, job_text])
            sim = float(cosine_similarity(tfidf[0:1], tfidf[1:2])[0][0])
            semantic_score = round(min(max(sim * 140.0, 20.0), 100.0), 1)
        except ValueError:
            semantic_score = 50.0

    # Experience match
    if candidate_exp_years >= job_exp_min_years:
        experience_score = 100.0
    elif job_exp_min_years - candidate_exp_years <= 1.0:
        experience_score = 75.0
    else:
        experience_score = 40.0

    # Preference match
    pref_score = 70.0
    work_modes = [w.lower() for w in candidate_preferences.get("work_modes", [])]
    emp_types = [e.lower() for e in candidate_preferences.get("employment_types", [])]
    pref_titles = [t.lower() for t in candidate_preferences.get("preferred_titles", [])]

    if not work_modes or job_work_mode.lower() in work_modes:
        pref_score += 10.0
    else:
        pref_score -= 20.0
    if not emp_types or job_employment_type.lower() in emp_types:
        pref_score += 10.0
    else:
        pref_score -= 20.0
    if any(pt in job_title.lower() for pt in pref_titles):
        pref_score += 10.0
    pref_score = max(0.0, min(100.0, pref_score))

    education_score = 90.0
    overall = round(
        0.45 * skill_score
        + 0.25 * semantic_score
        + 0.10 * education_score
        + 0.10 * experience_score
        + 0.10 * pref_score,
        1,
    )

    explanation = (
        f"Matched {len(matching)}/{len(job_set) or 1} required skills"
        + (f" ({', '.join(matching[:4])})" if matching else "")
        + f"; semantic relevance {semantic_score}%."
    )

    return {
        "overall_score": overall,
        "semantic_score": semantic_score,
        "skill_score": skill_score,
        "education_score": education_score,
        "experience_score": experience_score,
        "preference_score": pref_score,
        "matching_skills": matching,
        "missing_skills": missing,
        "explanation": explanation,
    }
