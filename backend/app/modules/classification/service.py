from typing import Any, Dict, List, Optional, Tuple
from sqlalchemy.orm import Session

from app.models.domain import CareerDomain
from app.modules.classification.taxonomy import CAREER_TAXONOMY

NON_TECH_TITLE_HINTS = (
    "copywriter",
    "content creator",
    "live-shopping",
    "inside sales",
    "sales ",
    "customer success",
    "customer service",
    "patient care",
    "office assistant",
    "flight test",
    "radar navigation",
    "account executive",
    "business development",
    "telecaller",
    "recruiter",
    "finance & accounting",
    "accounting manager",
    "operations specialist",
    "working student - operations",
    "communitymanager",
    "legal engineer",
    "marketing",
    "communications manager",
    "social media",
    "artist manager",
    "influencer manager",
)


def seed_career_domains(db: Session) -> Dict[str, CareerDomain]:
    domains: Dict[str, CareerDomain] = {}
    for slug, defn in CAREER_TAXONOMY.items():
        dom = db.query(CareerDomain).filter(CareerDomain.slug == slug).first()
        if not dom:
            dom = CareerDomain(
                slug=slug,
                name=defn.name,
                keywords=defn.keywords,
                excluded_keywords=defn.excluded_keywords,
                is_active=True,
            )
            db.add(dom)
            db.flush()
        domains[slug] = dom
    db.commit()
    return domains


def classify_job_text(
    title: str,
    description: str,
    required_skills: Optional[List[str]] = None,
) -> Tuple[Optional[str], float, str, Dict[str, Any]]:
    """
    Classify a job into a career domain.
    Returns (domain_slug, confidence_score, classification_status, explanation).
    """
    combined = f"{title} {description} {' '.join(required_skills or [])}".lower()
    title_lower = title.lower()
    scores: List[Tuple[str, float, List[str]]] = []

    is_non_tech_title = any(h in title_lower for h in NON_TECH_TITLE_HINTS)

    for slug, defn in CAREER_TAXONOMY.items():
        if slug == "cs_it" and is_non_tech_title:
            continue
        matched_kws = []
        title_hits = 0
        weight = 0.0
        for kw in defn.keywords:
            if kw in title_lower:
                weight += 2.5
                title_hits += 1
                matched_kws.append(kw)
            elif kw in combined:
                weight += 1.0
                matched_kws.append(kw)
        # Require either a title hit or >=3 distinct domain keywords in JD to avoid false positives
        if title_hits > 0 or len(matched_kws) >= 3:
            conf = min(round(weight / 5.5, 2), 0.99)
            scores.append((slug, conf, matched_kws[:8]))

    scores.sort(key=lambda x: x[1], reverse=True)
    if not scores or scores[0][1] < 0.40:
        return (
            scores[0][0] if scores else None,
            scores[0][1] if scores else 0.0,
            "unclassified",
            {"reason": "Insufficient domain confidence; routed for review", "candidates": [s[0] for s in scores[:2]]},
        )

    best_slug, best_conf, kws = scores[0]
    return (
        best_slug,
        best_conf,
        "classified",
        {"matched_keywords": kws, "runner_up": scores[1][0] if len(scores) > 1 else None},
    )
