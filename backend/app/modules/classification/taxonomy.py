from dataclasses import dataclass
from typing import Dict, List


@dataclass(frozen=True)
class DomainDefinition:
    slug: str
    name: str
    keywords: List[str]
    excluded_keywords: List[str]
    suitable_categories: List[str]
    suitable_titles: List[str]


CAREER_TAXONOMY: Dict[str, DomainDefinition] = {
    "cs_it": DomainDefinition(
        slug="cs_it",
        name="Information Technology / Computer Science",
        keywords=[
            "python", "java", "javascript", "typescript", "c++", "c#", "go", "rust",
            "react", "next.js", "nextjs", "angular", "vue", "node.js", "nodejs",
            "express", "fastapi", "django", "flask", "spring boot", "mongodb",
            "postgresql", "mysql", "redis", "docker", "kubernetes", "aws", "azure",
            "gcp", "machine learning", "deep learning", "nlp", "langchain", "rag",
            "llm", "generative ai", "computer vision", "data science", "data engineer",
            "software engineer", "software developer", "full stack", "frontend",
            "backend", "mern", "devops", "cloud engineer", "cybersecurity",
            "qa automation", "ui/ux", "computer science", "b.tech cs", "b.tech it",
            "bca", "mca", "html", "css", "tailwind", "sql", "git", "rest api",
        ],
        excluded_keywords=[
            "mechanical production", "manufacturing supervisor", "industrial maintenance",
            "civil construction", "site engineer", "quantity surveyor", "lathe",
            "cnc machining", "hvac", "structural steel", "concrete", "autocad civil",
            "electrical maintenance technician", "factory operations supervisor",
            "boiler", "welding", "plumbing", "masonry",
            "copywriter", "content creator", "live-shopping", "inside sales",
            "sales contractor", "customer success", "customer service", "patient care",
            "office assistant", "flight test", "radar navigation", "account executive",
            "recruiter", "talent acquisition", "hr executive", "telecaller",
            "finance & accounting", "accounting manager", "operations specialist",
            "working student - operations", "communitymanager",
        ],
        suitable_categories=[
            "Software Engineering",
            "Full Stack Development",
            "Frontend Development",
            "Backend Development",
            "AI/ML Engineering",
            "Python Development",
            "Data Engineering",
            "NLP Engineering",
            "Generative AI Engineering",
            "Cloud & DevOps",
        ],
        suitable_titles=[
            "Software Engineer",
            "Software Developer",
            "Full Stack Developer",
            "Frontend Developer",
            "Backend Developer",
            "Python Developer",
            "React Developer",
            "AI/ML Engineer",
            "Data Scientist",
            "Data Analyst",
            "DevOps Engineer",
        ],
    ),
    "mechanical": DomainDefinition(
        slug="mechanical",
        name="Mechanical Engineering",
        keywords=[
            "mechanical", "solidworks", "autocad", "catia", "ansys", "creo",
            "thermodynamics", "fluid mechanics", "cad", "cam", "cnc", "lathe",
            "manufacturing", "production engineer", "maintenance engineer",
            "automotive", "quality engineer", "industrial engineer", "hvac",
            "mechatronics", "finite element", "fea", "cfd", "gd&t",
        ],
        excluded_keywords=[
            "react developer", "next.js", "mern stack", "frontend developer",
            "civil construction", "quantity surveyor", "vlsi", "digital marketing",
        ],
        suitable_categories=[
            "Mechanical Design",
            "Manufacturing & Production",
            "Automotive Engineering",
            "Quality & Industrial Engineering",
        ],
        suitable_titles=[
            "Mechanical Design Engineer",
            "Production Engineer",
            "Manufacturing Engineer",
            "Maintenance Engineer",
            "CAD Engineer",
            "Automotive Engineer",
            "Quality Engineer",
            "Industrial Engineer",
        ],
    ),
    "civil": DomainDefinition(
        slug="civil",
        name="Civil Engineering",
        keywords=[
            "civil engineering", "structural", "staad.pro", "etabs", "revit",
            "autocad civil", "site engineer", "construction", "quantity surveyor",
            "surveying", "geotechnical", "concrete", "rcc", "planning engineer",
            "primavera", "bim", "highway", "transportation engineering",
        ],
        excluded_keywords=[
            "react developer", "backend developer", "machine learning",
            "mechanical production", "vlsi", "hr executive",
        ],
        suitable_categories=[
            "Structural Engineering",
            "Construction & Site Management",
            "Quantity Surveying & Planning",
        ],
        suitable_titles=[
            "Civil Engineer",
            "Structural Engineer",
            "Site Engineer",
            "Construction Engineer",
            "Quantity Surveyor",
            "Planning Engineer",
        ],
    ),
    "electrical_electronics": DomainDefinition(
        slug="electrical_electronics",
        name="Electrical & Electronics Engineering",
        keywords=[
            "electrical", "electronics", "embedded systems", "vlsi", "verilog",
            "vhdl", "pcb design", "altium", "kicad", "microcontroller", "stm32",
            "arduino", "esp32", "rtos", "power systems", "control systems",
            "matlab", "simulink", "plc", "scada", "fpga", "iot", "firmware",
        ],
        excluded_keywords=[
            "civil construction", "quantity surveyor", "digital marketing",
            "hr executive", "masonry",
        ],
        suitable_categories=[
            "Embedded Systems",
            "VLSI & Semiconductor",
            "Power & Control Systems",
            "PCB & Hardware Design",
        ],
        suitable_titles=[
            "Electrical Engineer",
            "Electronics Engineer",
            "Embedded Systems Engineer",
            "VLSI Engineer",
            "PCB Design Engineer",
            "Power Systems Engineer",
            "Control Systems Engineer",
        ],
    ),
    "business_management": DomainDefinition(
        slug="business_management",
        name="Business & Management",
        keywords=[
            "business analyst", "marketing", "digital marketing", "seo", "sem",
            "finance analyst", "financial modeling", "hr executive", "talent acquisition",
            "operations analyst", "management trainee", "excel", "power bi",
            "tableau", "crm", "salesforce", "bba", "mba", "b.com", "supply chain",
        ],
        excluded_keywords=[
            "vlsi", "cnc machining", "structural steel", "embedded firmware",
            "kubernetes", "deep learning",
        ],
        suitable_categories=[
            "Business Analysis",
            "Marketing & Growth",
            "Finance & Accounting",
            "Human Resources",
            "Operations & Management",
        ],
        suitable_titles=[
            "Business Analyst",
            "Marketing Specialist",
            "Digital Marketing Executive",
            "Finance Analyst",
            "HR Executive",
            "Operations Analyst",
            "Management Trainee",
        ],
    ),
}
