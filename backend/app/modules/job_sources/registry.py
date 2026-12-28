from dataclasses import dataclass
from typing import Dict, List
from sqlalchemy.orm import Session

from app.models.job import JobSource, SourceCapability


@dataclass(frozen=True)
class SourceDefinition:
    adapter_key: str
    name: str
    base_url: str
    category: str
    integration_status: str  # fetching_jobs | connected | registered | temporarily_unavailable
    discovery_authorized: bool
    direct_apply_authorized: bool
    requires_oauth: bool
    rate_limit_per_hour: int
    notes: str


UNIVERSAL_SOURCES: List[SourceDefinition] = [
    # 1. Indian job portals (1-12)
    SourceDefinition("linkedin_jobs", "LinkedIn Jobs", "https://www.linkedin.com/jobs/", "indian_portal", "registered", False, False, True, 30, "Requires official LinkedIn Partner OAuth approval; Assisted/External handoff supported"),
    SourceDefinition("indeed_india", "Indeed India", "https://in.indeed.com/", "indian_portal", "registered", False, False, True, 30, "Requires official Indeed Publisher/Partner API onboarding"),
    SourceDefinition("naukri", "Naukri", "https://www.naukri.com/", "indian_portal", "registered", False, False, False, 30, "No public API; Assisted/External handoff only"),
    SourceDefinition("foundit", "Foundit", "https://www.foundit.in/", "indian_portal", "registered", False, False, False, 30, "No public API; Assisted/External handoff only"),
    SourceDefinition("shine", "Shine", "https://www.shine.com/", "indian_portal", "registered", False, False, False, 30, "No public API; Assisted/External handoff only"),
    SourceDefinition("timesjobs", "TimesJobs", "https://www.timesjobs.com/", "indian_portal", "registered", False, False, False, 30, "No public API; Assisted/External handoff only"),
    SourceDefinition("freshersworld", "Freshersworld", "https://www.freshersworld.com/", "indian_portal", "registered", False, False, False, 30, "No public API; Assisted/External handoff only"),
    SourceDefinition("apna", "Apna", "https://apna.co/", "indian_portal", "registered", False, False, False, 30, "No public API; Assisted/External handoff only"),
    SourceDefinition("workindia", "WorkIndia", "https://www.workindia.in/", "indian_portal", "registered", False, False, False, 30, "No public API; Assisted/External handoff only"),
    SourceDefinition("ncs_india", "National Career Service", "https://www.ncs.gov.in/", "indian_portal", "registered", False, False, False, 30, "Government portal; partner API authorization required"),
    SourceDefinition("mahaswayam", "MahaSwayam", "https://rojgar.mahaswayam.gov.in/", "indian_portal", "registered", False, False, False, 30, "State employment portal; external handoff only"),
    SourceDefinition("jobhai", "Job Hai", "https://www.jobhai.com/", "indian_portal", "registered", False, False, False, 30, "No public API; external handoff only"),

    # 2. Internship and student hiring (13-21)
    SourceDefinition("internshala", "Internshala", "https://internshala.com/", "internship_student", "registered", False, False, False, 30, "No public API; Assisted/External handoff only"),
    SourceDefinition("aicte_internship", "AICTE Internship", "https://internship.aicte-india.org/", "internship_student", "registered", False, False, False, 30, "Government portal; external handoff only"),
    SourceDefinition("unstop", "Unstop", "https://unstop.com/", "internship_student", "registered", False, False, False, 30, "Partner API required; external handoff only"),
    SourceDefinition("letsintern", "LetsIntern", "https://letsintern.com/", "internship_student", "registered", False, False, False, 30, "No public API; external handoff only"),
    SourceDefinition("youth4work", "Youth4work", "https://www.youth4work.com/", "internship_student", "registered", False, False, False, 30, "No public API; external handoff only"),
    SourceDefinition("superset", "Superset", "https://joinsuperset.com/", "internship_student", "registered", False, False, False, 30, "Campus placement platform; institutional SSO"),
    SourceDefinition("talentbattle", "TalentBattle", "https://talentbattle.in/", "internship_student", "registered", False, False, False, 30, "No public API; external handoff only"),
    SourceDefinition("nats_india", "NATS", "https://nats.education.gov.in/", "internship_student", "registered", False, False, False, 30, "Government apprenticeship portal; external handoff"),
    SourceDefinition("apprenticeship_india", "Apprenticeship India", "https://www.apprenticeshipindia.gov.in/", "internship_student", "registered", False, False, False, 30, "Government apprenticeship portal; external handoff"),

    # 3. IT and startup platforms (22-33)
    SourceDefinition("cutshort", "Cutshort", "https://cutshort.io/", "it_startup", "registered", False, False, False, 30, "Partner API required; external handoff"),
    SourceDefinition("instahyre", "Instahyre", "https://www.instahyre.com/", "it_startup", "registered", False, False, False, 30, "No public API; external handoff"),
    SourceDefinition("hirist", "Hirist", "https://www.hirist.tech/", "it_startup", "registered", False, False, False, 30, "No public API; external handoff"),
    SourceDefinition("wellfound", "Wellfound", "https://wellfound.com/", "it_startup", "registered", False, False, False, 30, "No public API; external handoff"),
    SourceDefinition("yc_jobs", "Y Combinator Jobs", "https://www.ycombinator.com/jobs", "it_startup", "registered", False, False, False, 30, "No public API; external handoff"),
    SourceDefinition("hackerearth", "HackerEarth", "https://www.hackerearth.com/", "it_startup", "registered", False, False, False, 30, "Partner API required; external handoff"),
    SourceDefinition("tophire", "TopHire", "https://tophire.co/", "it_startup", "registered", False, False, False, 30, "No public API; external handoff"),
    SourceDefinition("hasjob", "Hasjob", "https://hasjob.co/", "it_startup", "registered", False, False, False, 30, "No public API; external handoff"),
    SourceDefinition("turing", "Turing", "https://www.turing.com/jobs", "it_startup", "registered", False, False, False, 30, "No public API; external handoff"),
    SourceDefinition("arc_dev", "Arc", "https://arc.dev/", "it_startup", "registered", False, False, False, 30, "No public API; external handoff"),
    SourceDefinition("dice", "Dice", "https://www.dice.com/", "it_startup", "registered", False, False, False, 30, "Partner API required; external handoff"),
    SourceDefinition("techfetch", "TechFetch", "https://www.techfetch.com/", "it_startup", "registered", False, False, False, 30, "No public API; external handoff"),

    # 4. Remote job platforms (34-44)
    SourceDefinition("remoteok_public", "Remote OK", "https://remoteok.com/", "remote_platform", "fetching_jobs", True, False, False, 60, "Official public JSON job feed"),
    SourceDefinition("weworkremotely", "We Work Remotely", "https://weworkremotely.com/", "remote_platform", "fetching_jobs", True, False, False, 60, "Official public programming RSS feed"),
    SourceDefinition("remotive_public", "Remotive", "https://remotive.com/", "remote_platform", "fetching_jobs", True, False, False, 60, "Official public Remotive Jobs API (software-dev)"),
    SourceDefinition("himalayas_public", "Himalayas", "https://himalayas.app/jobs", "remote_platform", "fetching_jobs", True, False, False, 60, "Official public Himalayas Jobs API"),
    SourceDefinition("workingnomads", "Working Nomads", "https://www.workingnomads.com/jobs", "remote_platform", "registered", False, False, False, 30, "Public feed integration planned"),
    SourceDefinition("flexjobs", "FlexJobs", "https://www.flexjobs.com/", "remote_platform", "registered", False, False, False, 30, "Subscription platform; external handoff"),
    SourceDefinition("remote_co", "Remote.co", "https://remote.co/remote-jobs/", "remote_platform", "registered", False, False, False, 30, "No public API; external handoff"),
    SourceDefinition("jobspresso", "Jobspresso", "https://jobspresso.co/", "remote_platform", "registered", False, False, False, 30, "No public API; external handoff"),
    SourceDefinition("wellfound_remote", "Wellfound Remote", "https://wellfound.com/remote", "remote_platform", "registered", False, False, False, 30, "No public API; external handoff"),
    SourceDefinition("nodesk", "NoDesk", "https://nodesk.co/remote-jobs/", "remote_platform", "registered", False, False, False, 30, "No public API; external handoff"),
    SourceDefinition("jobgether", "Jobgether", "https://jobgether.com/", "remote_platform", "registered", False, False, False, 30, "Partner API required; external handoff"),

    # 5. Official company career pages (45-70)
    SourceDefinition("google_careers", "Google", "https://www.google.com/about/careers/applications/", "company_career", "registered", False, False, False, 30, "Official careers portal; external handoff"),
    SourceDefinition("microsoft_careers", "Microsoft", "https://careers.microsoft.com/", "company_career", "registered", False, False, False, 30, "Official careers portal; external handoff"),
    SourceDefinition("amazon_jobs", "Amazon", "https://www.amazon.jobs/", "company_career", "registered", False, False, False, 30, "Official careers portal; external handoff"),
    SourceDefinition("apple_jobs", "Apple", "https://jobs.apple.com/", "company_career", "registered", False, False, False, 30, "Official careers portal; external handoff"),
    SourceDefinition("meta_careers", "Meta", "https://www.metacareers.com/", "company_career", "registered", False, False, False, 30, "Official careers portal; external handoff"),
    SourceDefinition("nvidia_careers", "NVIDIA", "https://www.nvidia.com/en-us/about-nvidia/careers/", "company_career", "registered", False, False, False, 30, "Official careers portal; external handoff"),
    SourceDefinition("adobe_careers", "Adobe", "https://careers.adobe.com/", "company_career", "registered", False, False, False, 30, "Official careers portal; external handoff"),
    SourceDefinition("salesforce_careers", "Salesforce", "https://careers.salesforce.com/", "company_career", "registered", False, False, False, 30, "Official careers portal; external handoff"),
    SourceDefinition("ibm_careers", "IBM", "https://www.ibm.com/careers", "company_career", "registered", False, False, False, 30, "Official careers portal; external handoff"),
    SourceDefinition("oracle_careers", "Oracle", "https://www.oracle.com/careers/", "company_career", "registered", False, False, False, 30, "Official careers portal; external handoff"),
    SourceDefinition("sap_jobs", "SAP", "https://jobs.sap.com/", "company_career", "registered", False, False, False, 30, "Official careers portal; external handoff"),
    SourceDefinition("intel_jobs", "Intel", "https://jobs.intel.com/", "company_career", "registered", False, False, False, 30, "Official careers portal; external handoff"),
    SourceDefinition("qualcomm_careers", "Qualcomm", "https://careers.qualcomm.com/", "company_career", "registered", False, False, False, 30, "Official careers portal; external handoff"),
    SourceDefinition("cisco_jobs", "Cisco", "https://jobs.cisco.com/", "company_career", "registered", False, False, False, 30, "Official careers portal; external handoff"),
    SourceDefinition("tcs_careers", "TCS", "https://www.tcs.com/careers", "company_career", "registered", False, False, False, 30, "Official careers portal; external handoff"),
    SourceDefinition("infosys_careers", "Infosys", "https://www.infosys.com/careers/", "company_career", "registered", False, False, False, 30, "Official careers portal; external handoff"),
    SourceDefinition("wipro_careers", "Wipro", "https://careers.wipro.com/", "company_career", "registered", False, False, False, 30, "Official careers portal; external handoff"),
    SourceDefinition("accenture_careers", "Accenture", "https://www.accenture.com/in-en/careers", "company_career", "registered", False, False, False, 30, "Official careers portal; external handoff"),
    SourceDefinition("cognizant_careers", "Cognizant", "https://careers.cognizant.com/", "company_career", "registered", False, False, False, 30, "Official careers portal; external handoff"),
    SourceDefinition("capgemini_careers", "Capgemini", "https://www.capgemini.com/careers/", "company_career", "registered", False, False, False, 30, "Official careers portal; external handoff"),
    SourceDefinition("hcltech_careers", "HCLTech", "https://www.hcltech.com/careers", "company_career", "registered", False, False, False, 30, "Official careers portal; external handoff"),
    SourceDefinition("techmahindra_careers", "Tech Mahindra", "https://careers.techmahindra.com/", "company_career", "registered", False, False, False, 30, "Official careers portal; external handoff"),
    SourceDefinition("ltimindtree_careers", "LTIMindtree", "https://www.ltimindtree.com/careers/", "company_career", "registered", False, False, False, 30, "Official careers portal; external handoff"),
    SourceDefinition("persistent_careers", "Persistent Systems", "https://www.persistent.com/careers/", "company_career", "registered", False, False, False, 30, "Official careers portal; external handoff"),
    SourceDefinition("flipkart_careers", "Flipkart", "https://www.flipkartcareers.com/", "company_career", "registered", False, False, False, 30, "Official careers portal; external handoff"),
    SourceDefinition("jpmorgan_careers", "JPMorgan Chase", "https://careers.jpmorgan.com/", "company_career", "registered", False, False, False, 30, "Official careers portal; external handoff"),

    # 6. Additional discovery communities (71-77)
    SourceDefinition("github_jobs_community", "GitHub", "https://github.com/", "community", "registered", False, False, True, 60, "OAuth / GitHub API integration"),
    SourceDefinition("dev_to", "DEV Community", "https://dev.to/", "community", "registered", False, False, False, 60, "Forem API available for listings"),
    SourceDefinition("reddit_developers_india", "Developers India", "https://www.reddit.com/r/developersIndia/", "community", "registered", False, False, True, 30, "Requires Reddit API OAuth"),
    SourceDefinition("reddit_internships", "Reddit Internships", "https://www.reddit.com/r/Internships/", "community", "registered", False, False, True, 30, "Requires Reddit API OAuth"),
    SourceDefinition("reddit_forhire", "Reddit For Hire", "https://www.reddit.com/r/forhire/", "community", "registered", False, False, True, 30, "Requires Reddit API OAuth"),
    SourceDefinition("producthunt", "Product Hunt", "https://www.producthunt.com/", "community", "registered", False, False, True, 30, "GraphQL API requires OAuth token"),
    SourceDefinition("glassdoor_india", "Glassdoor", "https://www.glassdoor.co.in/", "community", "registered", False, False, False, 30, "Closed partner API; external handoff"),

    # Active ATS / Aggregator Connectors (also tracked in registry)
    SourceDefinition("arbeitnow_public", "Arbeitnow", "https://www.arbeitnow.com/", "remote_platform", "fetching_jobs", True, False, False, 60, "Official public Arbeitnow Job Board API"),
    SourceDefinition("greenhouse_public", "Greenhouse (Stripe)", "https://boards.greenhouse.io/stripe", "company_career", "fetching_jobs", True, False, False, 60, "Official public Greenhouse Board API"),
    SourceDefinition("greenhouse_figma", "Greenhouse (Figma)", "https://boards.greenhouse.io/figma", "company_career", "fetching_jobs", True, False, False, 60, "Official public Greenhouse Board API"),
    SourceDefinition("greenhouse_gitlab", "Greenhouse (GitLab)", "https://boards.greenhouse.io/gitlab", "company_career", "fetching_jobs", True, False, False, 60, "Official public Greenhouse Board API"),
    SourceDefinition("greenhouse_cloudflare", "Greenhouse (Cloudflare)", "https://boards.greenhouse.io/cloudflare", "company_career", "fetching_jobs", True, False, False, 60, "Official public Greenhouse Board API"),
    SourceDefinition("adzuna_api", "Adzuna Job Aggregator", "https://www.adzuna.in/", "indian_portal", "connected", True, False, False, 60, "Authorized API (requires ADZUNA_APP_ID & ADZUNA_APP_KEY)"),
]

SOURCE_META_BY_KEY: Dict[str, SourceDefinition] = {s.adapter_key: s for s in UNIVERSAL_SOURCES}


def seed_all_universal_sources(db: Session) -> int:
    """Ensure all 77+ universal job sources exist in job_sources & source_capabilities."""
    created = 0
    for sdef in UNIVERSAL_SOURCES:
        src = db.query(JobSource).filter(JobSource.adapter_key == sdef.adapter_key).first()
        if not src:
            src = JobSource(
                name=sdef.name,
                adapter_key=sdef.adapter_key,
                base_url=sdef.base_url,
                is_enabled=sdef.discovery_authorized,
                last_sync_status=sdef.integration_status,
            )
            db.add(src)
            db.flush()
            db.add(
                SourceCapability(
                    source_id=src.id,
                    job_discovery_authorized=sdef.discovery_authorized,
                    job_details_authorized=sdef.discovery_authorized,
                    direct_apply_authorized=sdef.direct_apply_authorized,
                    assisted_apply_supported=True,
                    rate_limit_per_hour=sdef.rate_limit_per_hour,
                    requires_oauth=sdef.requires_oauth,
                    notes=sdef.notes,
                )
            )
            created += 1
        else:
            if not src.base_url:
                src.base_url = sdef.base_url
    db.commit()
    return created
