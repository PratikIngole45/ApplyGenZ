import hashlib
import html
import re
import time
from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Dict, List, Optional

import httpx

from app.modules.resume_parser.parser import KNOWN_SKILLS

_BREAKER_FAILURES: Dict[str, int] = {}
_BREAKER_OPEN_UNTIL: Dict[str, float] = {}
_BREAKER_THRESHOLD = 3
_BREAKER_COOLDOWN_SEC = 120.0


def get_breaker_states() -> Dict[str, str]:
    now = time.monotonic()
    return {
        k: ("open" if _BREAKER_OPEN_UNTIL.get(k, 0.0) > now else "closed")
        for k in set(_BREAKER_FAILURES.keys()) | set(_BREAKER_OPEN_UNTIL.keys())
    }


def _safe_get(client: httpx.Client, url: str, source_key: str, **kwargs) -> Optional[httpx.Response]:
    now = time.monotonic()
    if _BREAKER_OPEN_UNTIL.get(source_key, 0.0) > now:
        return None
    for attempt in range(3):
        try:
            resp = client.get(url, **kwargs)
            if resp.status_code < 500:
                _BREAKER_FAILURES[source_key] = 0
                return resp
        except Exception:
            pass
        if attempt < 2:
            time.sleep(0.4 * (2**attempt))
    fails = _BREAKER_FAILURES.get(source_key, 0) + 1
    _BREAKER_FAILURES[source_key] = fails
    if fails >= _BREAKER_THRESHOLD:
        _BREAKER_OPEN_UNTIL[source_key] = time.monotonic() + _BREAKER_COOLDOWN_SEC
    return None


def _strip_html(raw: str) -> str:
    text = html.unescape(raw or "")
    text = re.sub(r"<[^>]+>", " ", text)
    return re.sub(r"\s+", " ", text).strip()


def _extract_skills_from_text(text: str, extra_tags: Optional[List[str]] = None) -> List[str]:
    found: List[str] = []
    seen = set()
    for tag in extra_tags or []:
        t = tag.strip()
        if t and t.lower() not in seen and len(t) <= 32:
            seen.add(t.lower())
            found.append(t)
    text_lower = text.lower()
    for sk in KNOWN_SKILLS:
        if re.search(r"(?<![a-z0-9])" + re.escape(sk) + r"(?![a-z0-9])", text_lower):
            if sk.lower() not in seen:
                seen.add(sk.lower())
                found.append(sk.title() if len(sk) > 3 else sk.upper())
    return found[:12]


@dataclass
class NormalizedJob:
    external_job_id: str
    title: str
    company: str
    description: str
    original_url: str
    required_skills: List[str] = field(default_factory=list)
    employment_type: str = "full_time"
    work_mode: str = "remote"
    location: str = "Remote"
    salary_min: Optional[int] = None
    salary_max: Optional[int] = None
    experience_min_years: float = 0.0
    application_method: str = "assisted"
    posted_at: Optional[datetime] = None

    @property
    def normalized_url(self) -> str:
        return self.original_url.split("?")[0].rstrip("/").lower()

    @property
    def content_fingerprint(self) -> str:
        raw = f"{self.title.lower().strip()}|{self.company.lower().strip()}|{self.description[:200].lower().strip()}"
        return hashlib.sha256(raw.encode("utf-8")).hexdigest()


class BaseJobAdapter(ABC):
    adapter_key: str
    source_name: str
    job_discovery_authorized: bool = False
    direct_apply_authorized: bool = False
    assisted_apply_supported: bool = True

    @abstractmethod
    def fetch_jobs(self, limit: int = 25) -> List[NormalizedJob]:
        raise NotImplementedError


class RemotivePublicAdapter(BaseJobAdapter):
    """Fetches real remote jobs & internships from Remotive's official public API."""

    adapter_key = "remotive_public"
    source_name = "Remotive"
    job_discovery_authorized = True
    direct_apply_authorized = False
    assisted_apply_supported = True

    def fetch_jobs(self, limit: int = 50) -> List[NormalizedJob]:
        url = f"https://remotive.com/api/remote-jobs?category=software-dev&limit={min(limit, 50)}"
        try:
            with httpx.Client(timeout=15.0) as client:
                resp = _safe_get(client, url, self.adapter_key)
                if not resp:
                    return []
                resp.raise_for_status()
                data = resp.json()
        except Exception:
            return []

        results: List[NormalizedJob] = []
        for item in data.get("jobs", [])[:limit]:
            title = item.get("title", "Remote Role")
            desc = _strip_html(item.get("description", ""))
            tags = item.get("tags") or []
            skills = _extract_skills_from_text(f"{title} {desc}", tags)
            jtype = (item.get("job_type") or "").lower()
            emp_type = "internship" if ("intern" in title.lower() or "intern" in jtype) else "full_time"
            results.append(
                NormalizedJob(
                    external_job_id=str(item["id"]),
                    title=title,
                    company=item.get("company_name", "Company"),
                    description=desc[:4000],
                    original_url=item.get("url", "https://remotive.com"),
                    required_skills=skills,
                    employment_type=emp_type,
                    work_mode="remote",
                    location=item.get("candidate_required_location") or "Remote",
                    application_method="external",
                    posted_at=datetime.now(timezone.utc),
                )
            )
        return results


class ArbeitnowPublicAdapter(BaseJobAdapter):
    """Fetches real jobs & internships from Arbeitnow's official public Job Board API."""

    adapter_key = "arbeitnow_public"
    source_name = "Arbeitnow"
    job_discovery_authorized = True
    direct_apply_authorized = False
    assisted_apply_supported = True

    def fetch_jobs(self, limit: int = 25) -> List[NormalizedJob]:
        url = "https://www.arbeitnow.com/api/job-board-api"
        try:
            with httpx.Client(timeout=15.0) as client:
                resp = _safe_get(client, url, self.adapter_key)
                if not resp:
                    return []
                resp.raise_for_status()
                data = resp.json()
        except Exception:
            return []

        results: List[NormalizedJob] = []
        for item in data.get("data", [])[:limit]:
            title = item.get("title", "Role")
            desc = _strip_html(item.get("description", ""))
            tags = item.get("tags") or []
            job_types = " ".join(item.get("job_types") or []).lower()
            skills = _extract_skills_from_text(f"{title} {desc}", tags)
            emp_type = "internship" if ("intern" in title.lower() or "intern" in job_types or "working student" in title.lower()) else "full_time"
            is_remote = bool(item.get("remote"))
            results.append(
                NormalizedJob(
                    external_job_id=str(item.get("slug", "")),
                    title=title,
                    company=item.get("company_name", "Company"),
                    description=desc[:4000],
                    original_url=item.get("url", "https://www.arbeitnow.com"),
                    required_skills=skills,
                    employment_type=emp_type,
                    work_mode="remote" if is_remote else "onsite",
                    location=item.get("location") or ("Remote" if is_remote else "Europe"),
                    application_method="external",
                    posted_at=datetime.now(timezone.utc),
                )
            )
        return results


class GreenhousePublicAdapter(BaseJobAdapter):
    """Fetches real public jobs from an official Greenhouse Board API."""

    adapter_key = "greenhouse_public"
    source_name = "Greenhouse (Stripe)"
    job_discovery_authorized = True
    direct_apply_authorized = False
    assisted_apply_supported = True

    def __init__(self, board_token: str = "stripe"):
        self.board_token = board_token
        self.adapter_key = "greenhouse_public" if board_token == "stripe" else f"greenhouse_{board_token}"
        self.source_name = f"Greenhouse ({board_token.title()})"

    def fetch_jobs(self, limit: int = 50) -> List[NormalizedJob]:
        url = f"https://boards-api.greenhouse.io/v1/boards/{self.board_token}/jobs?content=true"
        try:
            with httpx.Client(timeout=15.0) as client:
                resp = _safe_get(client, url, self.adapter_key)
                if not resp:
                    return []
                resp.raise_for_status()
                data = resp.json()
        except Exception:
            return []

        results: List[NormalizedJob] = []
        for item in data.get("jobs", [])[:limit]:
            loc = (item.get("location") or {}).get("name", "Remote")
            title = item.get("title", "Software Role")
            desc = _strip_html(item.get("content", "") or title)
            skills = _extract_skills_from_text(f"{title} {desc}")
            work_mode = "remote" if "remote" in loc.lower() else "onsite"
            emp_type = "internship" if "intern" in title.lower() else "full_time"
            results.append(
                NormalizedJob(
                    external_job_id=str(item["id"]),
                    title=title,
                    company=self.board_token.title(),
                    description=desc[:4000],
                    original_url=item.get("absolute_url", f"https://boards.greenhouse.io/{self.board_token}"),
                    required_skills=skills,
                    employment_type=emp_type,
                    work_mode=work_mode,
                    location=loc,
                    application_method="assisted",
                    posted_at=datetime.now(timezone.utc),
                )
            )
        return results


class AdzunaAggregatorAdapter(BaseJobAdapter):
    """Authorized Adzuna Job Search API adapter (requires ADZUNA_APP_ID & ADZUNA_APP_KEY)."""

    adapter_key = "adzuna_api"
    source_name = "Adzuna Job Aggregator"
    job_discovery_authorized = True
    direct_apply_authorized = False
    assisted_apply_supported = True

    def fetch_jobs(self, limit: int = 25) -> List[NormalizedJob]:
        from app.core.config import settings

        if not settings.ADZUNA_APP_ID or not settings.ADZUNA_APP_KEY:
            return []
        url = (
            f"https://api.adzuna.com/v1/api/jobs/{settings.ADZUNA_COUNTRY}/search/1"
            f"?app_id={settings.ADZUNA_APP_ID}&app_key={settings.ADZUNA_APP_KEY}"
            f"&results_per_page={min(limit, 50)}&content-type=application/json"
        )
        try:
            with httpx.Client(timeout=10.0) as client:
                resp = _safe_get(client, url, self.adapter_key)
                if not resp:
                    return []
                resp.raise_for_status()
                data = resp.json()
        except Exception:
            return []

        results: List[NormalizedJob] = []
        for item in data.get("results", [])[:limit]:
            loc = (item.get("location") or {}).get("display_name", "India")
            title = item.get("title", "Role")
            desc = _strip_html(item.get("description", title))
            skills = _extract_skills_from_text(f"{title} {desc}")
            results.append(
                NormalizedJob(
                    external_job_id=str(item.get("id", "")),
                    title=title,
                    company=(item.get("company") or {}).get("display_name", "Company"),
                    description=desc[:4000],
                    original_url=item.get("redirect_url", "https://www.adzuna.in"),
                    required_skills=skills,
                    location=loc,
                    work_mode="remote" if "remote" in loc.lower() else "onsite",
                    salary_min=int(item["salary_min"]) if item.get("salary_min") else None,
                    salary_max=int(item["salary_max"]) if item.get("salary_max") else None,
                    application_method="external",
                    posted_at=datetime.now(timezone.utc),
                )
            )
        return results


class MockDevJobAdapter(BaseJobAdapter):
    """Test-only deterministic adapter for pytest. Never available in development or production."""

    adapter_key = "mock_dev"
    source_name = "Test Fixture"
    job_discovery_authorized = True
    direct_apply_authorized = True
    assisted_apply_supported = True

    def fetch_jobs(self, limit: int = 25) -> List[NormalizedJob]:
        now = datetime.now(timezone.utc)
        jobs = [
            NormalizedJob(
                external_job_id="mock-cs-1",
                title="Python Developer Intern",
                company="NovaStack AI",
                description="Build FastAPI backend services, PostgreSQL schemas, and RAG pipelines using Python and Docker.",
                original_url="https://jobs.example.com/python-intern",
                required_skills=["Python", "FastAPI", "PostgreSQL", "Docker"],
                employment_type="internship",
                work_mode="remote",
                location="Remote (India)",
                salary_min=25000,
                salary_max=35000,
                application_method="direct",
                posted_at=now,
            ),
            NormalizedJob(
                external_job_id="mock-cs-2",
                title="AI/ML Engineer Intern",
                company="VectorMind Labs",
                description="Work on Machine Learning, Deep Learning, NLP, LangChain, and RAG evaluation.",
                original_url="https://jobs.example.com/aiml-intern",
                required_skills=["Python", "Machine Learning", "Deep Learning", "NLP", "LangChain", "RAG"],
                employment_type="internship",
                work_mode="hybrid",
                location="Bengaluru",
                salary_min=35000,
                salary_max=45000,
                application_method="assisted",
                posted_at=now,
            ),
            NormalizedJob(
                external_job_id="mock-cs-3",
                title="Full Stack Developer",
                company="CloudPulse SaaS",
                description="Develop Next.js, React, TypeScript frontend and Node.js / MongoDB / FastAPI backend.",
                original_url="https://jobs.example.com/fullstack-dev",
                required_skills=["React", "Next.js", "TypeScript", "Node.js", "MongoDB"],
                employment_type="full_time",
                work_mode="remote",
                location="Remote",
                salary_min=800000,
                salary_max=1200000,
                application_method="direct",
                posted_at=now,
            ),
            NormalizedJob(
                external_job_id="mock-mech-1",
                title="Mechanical Production Engineer",
                company="Bharat Heavy Gears",
                description="Oversee CNC machining, lathe operations, manufacturing quality, and CAD assembly.",
                original_url="https://jobs.example.com/mech-prod",
                required_skills=["SolidWorks", "AutoCAD", "Manufacturing"],
                employment_type="full_time",
                work_mode="onsite",
                location="Pune",
                application_method="external",
                posted_at=now,
            ),
            NormalizedJob(
                external_job_id="mock-civil-1",
                title="Civil Site Engineer",
                company="MetroInfra Corp",
                description="Manage civil construction, structural concrete inspection, AutoCAD Civil, and quantity surveying.",
                original_url="https://jobs.example.com/civil-site",
                required_skills=["AutoCAD", "STAAD.Pro"],
                employment_type="full_time",
                work_mode="onsite",
                location="Hyderabad",
                application_method="external",
                posted_at=now,
            ),
            NormalizedJob(
                external_job_id="mock-eee-1",
                title="Embedded Systems Engineer",
                company="SiliconEdge Robotics",
                description="Design STM32 firmware, RTOS drivers, PCB design, and IoT telemetry in C++ and Python.",
                original_url="https://jobs.example.com/embedded-eng",
                required_skills=["Embedded Systems", "C++", "Python", "PCB Design"],
                employment_type="full_time",
                work_mode="onsite",
                location="Chennai",
                application_method="assisted",
                posted_at=now,
            ),
            NormalizedJob(
                external_job_id="mock-uncertain-1",
                title="Operations Associate",
                company="General Ventures",
                description="Assist cross-functional teams with daily coordination and reporting.",
                original_url="https://jobs.example.com/ops-assoc",
                required_skills=[],
                employment_type="full_time",
                work_mode="onsite",
                location="Mumbai",
                application_method="external",
                posted_at=now,
            ),
        ]
        return jobs[:limit]


class RemoteOKPublicAdapter(BaseJobAdapter):
    """Fetches real remote jobs from Remote OK's official public JSON feed."""

    adapter_key = "remoteok_public"
    source_name = "Remote OK"
    job_discovery_authorized = True
    direct_apply_authorized = False
    assisted_apply_supported = True

    def fetch_jobs(self, limit: int = 30) -> List[NormalizedJob]:
        try:
            with httpx.Client(timeout=15.0, headers={"User-Agent": "ApplyGenZ/1.0"}) as client:
                resp = _safe_get(client, "https://remoteok.com/api", self.adapter_key)
                if not resp:
                    return []
                resp.raise_for_status()
                data = resp.json()
        except Exception:
            return []

        results: List[NormalizedJob] = []
        for item in data[1 : limit + 1] if isinstance(data, list) else []:
            if not isinstance(item, dict) or not item.get("position"):
                continue
            title = item["position"]
            desc = _strip_html(item.get("description", title))
            tags = item.get("tags") or []
            skills = _extract_skills_from_text(f"{title} {desc}", tags)
            emp_type = "internship" if "intern" in title.lower() else "full_time"
            results.append(
                NormalizedJob(
                    external_job_id=str(item.get("id", "")),
                    title=title,
                    company=item.get("company", "Company"),
                    description=desc[:4000],
                    original_url=item.get("url", "https://remoteok.com"),
                    required_skills=skills,
                    employment_type=emp_type,
                    work_mode="remote",
                    location=item.get("location") or "Remote",
                    salary_min=int(item["salary_min"]) if item.get("salary_min") else None,
                    salary_max=int(item["salary_max"]) if item.get("salary_max") else None,
                    application_method="external",
                    posted_at=datetime.now(timezone.utc),
                )
            )
        return results


class HimalayasPublicAdapter(BaseJobAdapter):
    """Fetches real remote jobs from Himalayas' official public API."""

    adapter_key = "himalayas_public"
    source_name = "Himalayas"
    job_discovery_authorized = True
    direct_apply_authorized = False
    assisted_apply_supported = True

    def fetch_jobs(self, limit: int = 30) -> List[NormalizedJob]:
        try:
            with httpx.Client(timeout=15.0) as client:
                resp = _safe_get(client, f"https://himalayas.app/jobs/api?limit={min(limit, 50)}", self.adapter_key)
                if not resp:
                    return []
                resp.raise_for_status()
                data = resp.json()
        except Exception:
            return []

        results: List[NormalizedJob] = []
        for item in (data.get("jobs") or [])[:limit]:
            title = item.get("title", "Remote Role")
            desc = _strip_html(item.get("description", title))
            cats = item.get("categories") or []
            skills = _extract_skills_from_text(f"{title} {desc}", cats)
            emp_type = "internship" if "intern" in title.lower() else "full_time"
            results.append(
                NormalizedJob(
                    external_job_id=str(item.get("guid") or item.get("applicationLink") or title),
                    title=title,
                    company=item.get("companyName", "Company"),
                    description=desc[:4000],
                    original_url=item.get("applicationLink") or "https://himalayas.app/jobs",
                    required_skills=skills,
                    employment_type=emp_type,
                    work_mode="remote",
                    location=", ".join(item.get("locationRestrictions") or []) or "Remote",
                    salary_min=int(item["minSalary"]) if item.get("minSalary") else None,
                    salary_max=int(item["maxSalary"]) if item.get("maxSalary") else None,
                    application_method="external",
                    posted_at=datetime.now(timezone.utc),
                )
            )
        return results


class JSearchAggregatorAdapter(BaseJobAdapter):
    """Authorized RapidAPI JSearch adapter (aggregates LinkedIn, Indeed, Glassdoor when RAPIDAPI_KEY is set)."""

    adapter_key = "jsearch_api"
    source_name = "JSearch (LinkedIn / Indeed Aggregator)"
    job_discovery_authorized = True
    direct_apply_authorized = False
    assisted_apply_supported = True

    def fetch_jobs(self, limit: int = 30) -> List[NormalizedJob]:
        from app.core.config import settings

        if not settings.RAPIDAPI_KEY:
            return []
        queries = [
            "software developer intern india",
            "python full stack developer fresher india",
            "ai ml intern remote",
        ]
        all_items: list = []
        try:
            with httpx.Client(
                timeout=15.0,
                headers={
                    "X-RapidAPI-Key": settings.RAPIDAPI_KEY,
                    "X-RapidAPI-Host": "jsearch.p.rapidapi.com",
                },
            ) as client:
                for q in queries:
                    resp = _safe_get(
                        client,
                        "https://jsearch.p.rapidapi.com/search-v2",
                        self.adapter_key,
                        params={"query": q},
                    )
                    if resp and resp.status_code == 200:
                        payload_data = resp.json().get("data")
                        if isinstance(payload_data, dict):
                            all_items.extend(payload_data.get("jobs") or [])
                        elif isinstance(payload_data, list):
                            all_items.extend(payload_data)
        except Exception:
            return []

        results: List[NormalizedJob] = []
        for item in all_items[:limit]:
            title = item.get("job_title", "Role")
            desc = _strip_html(item.get("job_description", title))
            skills = _extract_skills_from_text(f"{title} {desc}")
            emp = (item.get("job_employment_type") or "").lower()
            results.append(
                NormalizedJob(
                    external_job_id=str(item.get("job_id", title)),
                    title=title,
                    company=item.get("employer_name", "Company"),
                    description=desc[:4000],
                    original_url=item.get("job_apply_link") or "https://www.linkedin.com/jobs/",
                    required_skills=skills,
                    employment_type="internship" if ("intern" in title.lower() or "intern" in emp) else "full_time",
                    work_mode="remote" if item.get("job_is_remote") else "onsite",
                    location=item.get("job_city") or item.get("job_country") or "India",
                    salary_min=int(item["job_min_salary"]) if item.get("job_min_salary") else None,
                    salary_max=int(item["job_max_salary"]) if item.get("job_max_salary") else None,
                    application_method="external",
                    posted_at=datetime.now(timezone.utc),
                )
            )
        return results


class WeWorkRemotelyRSSAdapter(BaseJobAdapter):
    """Fetches real remote programming jobs from We Work Remotely's official public RSS feed."""

    adapter_key = "weworkremotely"
    source_name = "We Work Remotely"
    job_discovery_authorized = True
    direct_apply_authorized = False
    assisted_apply_supported = True

    def fetch_jobs(self, limit: int = 50) -> List[NormalizedJob]:
        import xml.etree.ElementTree as ET

        url = "https://weworkremotely.com/categories/remote-programming-jobs.rss"
        try:
            with httpx.Client(timeout=15.0, follow_redirects=True) as client:
                resp = _safe_get(client, url, self.adapter_key)
                if not resp:
                    return []
                resp.raise_for_status()
                root = ET.fromstring(resp.text)
        except Exception:
            return []

        results: List[NormalizedJob] = []
        for item in root.findall(".//item")[:limit]:
            raw_title = (item.findtext("title") or "Remote Developer").strip()
            company, title = ("Company", raw_title)
            if ":" in raw_title:
                parts = raw_title.split(":", 1)
                company, title = parts[0].strip(), parts[1].strip()
            link = (item.findtext("link") or "https://weworkremotely.com").strip()
            desc = _strip_html(item.findtext("description") or title)
            skills = _extract_skills_from_text(f"{title} {desc}")
            emp_type = "internship" if "intern" in title.lower() else "full_time"
            results.append(
                NormalizedJob(
                    external_job_id=link,
                    title=title,
                    company=company,
                    description=desc[:4000],
                    original_url=link,
                    required_skills=skills,
                    employment_type=emp_type,
                    work_mode="remote",
                    location="Remote",
                    application_method="external",
                    posted_at=datetime.now(timezone.utc),
                )
            )
        return results


LIVE_ADAPTER_KEYS = [
    "remotive_public",
    "remoteok_public",
    "himalayas_public",
    "weworkremotely",
    "arbeitnow_public",
    "greenhouse_public",
    "greenhouse_figma",
    "greenhouse_gitlab",
    "greenhouse_cloudflare",
    "adzuna_api",
    "jsearch_api",
]

ADAPTER_REGISTRY: Dict[str, BaseJobAdapter] = {
    "remotive_public": RemotivePublicAdapter(),
    "remoteok_public": RemoteOKPublicAdapter(),
    "himalayas_public": HimalayasPublicAdapter(),
    "weworkremotely": WeWorkRemotelyRSSAdapter(),
    "arbeitnow_public": ArbeitnowPublicAdapter(),
    "greenhouse_public": GreenhousePublicAdapter("stripe"),
    "greenhouse_figma": GreenhousePublicAdapter("figma"),
    "greenhouse_gitlab": GreenhousePublicAdapter("gitlab"),
    "greenhouse_cloudflare": GreenhousePublicAdapter("cloudflare"),
    "adzuna_api": AdzunaAggregatorAdapter(),
    "jsearch_api": JSearchAggregatorAdapter(),
    "mock_dev": MockDevJobAdapter(),
}
