import io
import re
from typing import Any, Dict, List, Tuple

from docx import Document
from pypdf import PdfReader

from app.modules.classification.taxonomy import CAREER_TAXONOMY

KNOWN_SKILLS: Dict[str, str] = {
    "python": "language",
    "java": "language",
    "javascript": "language",
    "typescript": "language",
    "c++": "language",
    "c#": "language",
    "go": "language",
    "rust": "language",
    "sql": "language",
    "react": "framework",
    "next.js": "framework",
    "nextjs": "framework",
    "node.js": "framework",
    "nodejs": "framework",
    "fastapi": "framework",
    "django": "framework",
    "flask": "framework",
    "spring boot": "framework",
    "mongodb": "tool",
    "postgresql": "tool",
    "mysql": "tool",
    "redis": "tool",
    "docker": "tool",
    "kubernetes": "tool",
    "aws": "tool",
    "git": "tool",
    "machine learning": "domain",
    "deep learning": "domain",
    "nlp": "domain",
    "langchain": "library",
    "rag": "domain",
    "scikit-learn": "library",
    "pytorch": "library",
    "tensorflow": "library",
    "solidworks": "tool",
    "autocad": "tool",
    "catia": "tool",
    "ansys": "tool",
    "staad.pro": "tool",
    "etabs": "tool",
    "revit": "tool",
    "embedded systems": "domain",
    "vlsi": "domain",
    "verilog": "language",
    "pcb design": "domain",
    "matlab": "tool",
    "simulink": "tool",
    "power bi": "tool",
    "tableau": "tool",
    "excel": "tool",
    "digital marketing": "domain",
    "financial modeling": "domain",
}


def extract_text_from_bytes(file_type: str, content: bytes) -> str:
    if file_type == "pdf":
        try:
            reader = PdfReader(io.BytesIO(content))
            pages = [page.extract_text() or "" for page in reader.pages]
            text = "\n".join(pages).strip()
            if text:
                return text
        except Exception:
            pass
        return content.decode("utf-8", errors="ignore")
    if file_type == "docx":
        try:
            doc = Document(io.BytesIO(content))
            return "\n".join(p.text for p in doc.paragraphs if p.text.strip())
        except Exception:
            return ""
    return ""


def _extract_email(text: str) -> str | None:
    m = re.search(r"[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}", text)
    return m.group(0) if m else None


def _extract_phone(text: str) -> str | None:
    m = re.search(r"(?<!\d)(?:\+?\d{1,3}[\s-]?)?(?:[6-9]\d{9}|\(\d{3}\)\s*\d{3}[-\s]\d{4})(?!\d)", text)
    return m.group(0).strip() if m else None


def _extract_name(lines: List[str]) -> str | None:
    skip_headers = {"resume", "curriculum vitae", "cv", "biodata", "profile"}
    for ln in lines[:4]:
        clean = ln.strip()
        if not clean or len(clean) >= 60 or "@" in clean or "http" in clean.lower():
            continue
        if clean.lower().strip(":-") in skip_headers:
            continue
        if re.search(r"\d{4,}", clean):
            continue
        return clean
    return None


def _extract_url(text: str, domain_hint: str) -> str | None:
    pattern = rf"https?://(?:www\.)?{re.escape(domain_hint)}[^\s,)]*"
    m = re.search(pattern, text, re.IGNORECASE)
    return m.group(0) if m else None


def _extract_cgpa(text: str) -> float | None:
    m = re.search(r"(?:cgpa|gpa)\s*[:\-]?\s*(\d(?:\.\d{1,2})?)", text, re.IGNORECASE)
    if m:
        val = float(m.group(1))
        if 0.0 <= val <= 10.0:
            return val
    return None


def _extract_skills(text_lower: str) -> List[Dict[str, str]]:
    found: List[Dict[str, str]] = []
    seen = set()
    for skill_name, category in KNOWN_SKILLS.items():
        pattern = r"(?<![a-z0-9])" + re.escape(skill_name) + r"(?![a-z0-9])"
        if re.search(pattern, text_lower):
            canonical = skill_name.title() if len(skill_name) > 3 else skill_name.upper()
            if skill_name in ("javascript", "typescript", "mongodb", "postgresql", "fastapi", "langchain"):
                canonical = {
                    "javascript": "JavaScript",
                    "typescript": "TypeScript",
                    "mongodb": "MongoDB",
                    "postgresql": "PostgreSQL",
                    "fastapi": "FastAPI",
                    "langchain": "LangChain",
                }[skill_name]
            elif skill_name in ("next.js", "nextjs"):
                canonical = "Next.js"
            elif skill_name in ("node.js", "nodejs"):
                canonical = "Node.js"
            elif skill_name == "c++":
                canonical = "C++"
            elif skill_name == "c#":
                canonical = "C#"
            if canonical.lower() not in seen:
                seen.add(canonical.lower())
                found.append({"name": canonical, "category": category})
    return found


def classify_candidate_text(text: str, skills: List[Dict[str, str]]) -> Dict[str, Any]:
    text_lower = text.lower()
    skill_names = {s["name"].lower() for s in skills}
    scores: List[Tuple[str, float]] = []

    for slug, domain in CAREER_TAXONOMY.items():
        hits = 0
        for kw in domain.keywords:
            if kw in skill_names or re.search(r"(?<![a-z0-9])" + re.escape(kw) + r"(?![a-z0-9])", text_lower):
                hits += 1
        if hits > 0:
            confidence = min(round(hits / 6.0, 2), 0.99)
            scores.append((slug, confidence))

    scores.sort(key=lambda x: x[1], reverse=True)
    primary_slug = scores[0][0] if scores else "cs_it"
    # Only include secondary domains with strong evidence (>= 0.65)
    secondary_slugs = [s for s, conf in scores[1:] if conf >= 0.65]

    # Interdisciplinary check: e.g. Mechanical/Civil/EEE with strong CS/Python/ML evidence
    if primary_slug != "cs_it" and len({"python", "machine learning", "deep learning", "react", "fastapi", "embedded systems"} & skill_names) >= 2:
        if "cs_it" not in secondary_slugs:
            secondary_slugs.append("cs_it")

    primary_def = CAREER_TAXONOMY[primary_slug]
    exp_level = "experienced" if re.search(r"\b(?:senior|lead|3\+\s*years|4\+\s*years|5\+\s*years)\b", text_lower) else "fresher"

    return {
        "primary_domain": primary_slug,
        "primary_domain_name": primary_def.name,
        "secondary_domains": secondary_slugs,
        "domain_scores": [{"slug": s, "confidence": c} for s, c in scores],
        "experience_level": exp_level,
        "suitable_job_categories": primary_def.suitable_categories,
        "suitable_job_titles": primary_def.suitable_titles,
    }


def parse_resume_text(raw_text: str) -> Dict[str, Any]:
    lines = [ln.strip() for ln in raw_text.splitlines() if ln.strip()]
    text_lower = raw_text.lower()
    skills = _extract_skills(text_lower)
    classification = classify_candidate_text(raw_text, skills)

    degree = None
    if re.search(r"\bb\.?tech\b", text_lower):
        degree = "B.Tech"
    elif re.search(r"\bm\.?tech\b", text_lower):
        degree = "M.Tech"
    elif re.search(r"\bb\.?e\b", text_lower):
        degree = "B.E"
    elif re.search(r"\bmba\b", text_lower):
        degree = "MBA"
    elif re.search(r"\bbca\b", text_lower):
        degree = "BCA"
    elif re.search(r"\bmca\b", text_lower):
        degree = "MCA"

    branch = None
    for b_kw, b_label in [
        ("computer science", "Computer Science"),
        ("information technology", "Information Technology"),
        ("mechanical", "Mechanical Engineering"),
        ("civil", "Civil Engineering"),
        ("electrical", "Electrical Engineering"),
        ("electronics", "Electronics Engineering"),
    ]:
        if b_kw in text_lower:
            branch = b_label
            break

    return {
        "personal": {
            "name": _extract_name(lines),
            "email": _extract_email(raw_text),
            "phone": _extract_phone(raw_text),
            "linkedin_url": _extract_url(raw_text, "linkedin.com"),
            "github_url": _extract_url(raw_text, "github.com"),
        },
        "education": {
            "degree": degree,
            "branch": branch,
            "cgpa": _extract_cgpa(raw_text),
        },
        "skills": skills,
        "classification": classification,
        "needs_user_validation": True,
    }
