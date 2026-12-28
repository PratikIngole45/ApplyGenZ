import io
from docx import Document


def _make_docx_bytes(text: str) -> bytes:
    doc = Document()
    for line in text.splitlines():
        doc.add_paragraph(line)
    buf = io.BytesIO()
    doc.save(buf)
    return buf.getvalue()


def _setup_user_with_resume(client, email: str, resume_text: str):
    reg = client.post("/api/v1/auth/register", json={"email": email, "password": "StrongPassword123!"})
    assert reg.status_code == 201
    headers = {"Authorization": f"Bearer {reg.json()['access_token']}"}
    docx_bytes = _make_docx_bytes(resume_text)
    up = client.post(
        "/api/v1/resumes/upload",
        headers=headers,
        data={"title": "Primary Resume", "set_as_primary": "true"},
        files={"file": ("resume.docx", docx_bytes, "application/vnd.openxmlformats-officedocument.wordprocessingml.document")},
    )
    assert up.status_code == 201, up.text
    return headers, up.json()


def test_mandatory_cs_relevance_filtering_and_matching(client):
    cs_resume = """
    Aarav Mehta
    B.Tech Computer Science | CGPA: 8.8
    Skills: Python, FastAPI, React, Next.js, TypeScript, Node.js, MongoDB, PostgreSQL, Machine Learning, Deep Learning, NLP, LangChain, RAG, Docker
    Projects: Built full-stack web apps and RAG-based AI systems.
    """
    headers, resume_data = _setup_user_with_resume(client, "cs_grad@example.com", cs_resume)
    parsed = resume_data["versions"][0]["parsed_json"]
    assert parsed["classification"]["primary_domain"] == "cs_it"

    # Sync dev fixture jobs
    sync = client.post("/api/v1/jobs/sync?adapter_key=mock_dev", headers=headers)
    assert sync.status_code == 200
    assert sync.json()["inserted"] >= 6

    # Default feed MUST include CS/IT jobs and MUST EXCLUDE Mechanical, Civil, Electrical, and Unclassified
    feed = client.get("/api/v1/jobs/feed", headers=headers)
    assert feed.status_code == 200
    titles = [j["title"] for j in feed.json()["items"]]

    assert "Python Developer Intern" in titles
    assert "AI/ML Engineer Intern" in titles
    assert "Full Stack Developer" in titles
    assert "Mechanical Production Engineer" not in titles
    assert "Civil Site Engineer" not in titles
    assert "Embedded Systems Engineer" not in titles
    assert "Operations Associate" not in titles

    # Unclassified jobs are accessible only via separate opt-in endpoint
    unc = client.get("/api/v1/jobs/unclassified", headers=headers)
    assert unc.status_code == 200
    assert any(j["title"] == "Operations Associate" for j in unc.json())


def test_mechanical_and_interdisciplinary_candidates(client):
    mech_resume = """
    Karan Verma
    B.Tech Mechanical Engineering | CGPA: 8.4
    Skills: SolidWorks, AutoCAD, CATIA, ANSYS, Manufacturing
    """
    mech_headers, _ = _setup_user_with_resume(client, "mech@example.com", mech_resume)
    client.post("/api/v1/jobs/sync?adapter_key=mock_dev", headers=mech_headers)

    mech_feed = client.get("/api/v1/jobs/feed", headers=mech_headers)
    mech_titles = [j["title"] for j in mech_feed.json()["items"]]
    assert "Mechanical Production Engineer" in mech_titles
    assert "Full Stack Developer" not in mech_titles

    # Interdisciplinary: Mechanical student with strong Python + Embedded Systems
    inter_resume = """
    Riya Patel
    B.Tech Mechanical Engineering
    Skills: SolidWorks, Python, Embedded Systems, C++, PCB Design, Machine Learning
    """
    inter_headers, inter_res = _setup_user_with_resume(client, "inter@example.com", inter_resume)
    cls = inter_res["versions"][0]["parsed_json"]["classification"]
    assert "cs_it" in cls["secondary_domains"] or cls["primary_domain"] == "cs_it"


def test_one_click_form_mapping_bulk_apply_and_duplicate_prevention(client):
    cs_resume = "Devansh Rao\nB.Tech Computer Science\nSkills: Python, FastAPI, React, Docker, Machine Learning"
    headers, _ = _setup_user_with_resume(client, "bulk@example.com", cs_resume)
    client.post("/api/v1/jobs/sync?adapter_key=mock_dev", headers=headers)

    feed = client.get("/api/v1/jobs/feed", headers=headers).json()["items"]
    assert len(feed) >= 2
    job_ids = [j["id"] for j in feed]

    # Form mapping /prepare: unvalidated profile must flag validation required & never fabricate missing phone
    prep = client.post("/api/v1/applications/prepare", headers=headers, json={"job_id": job_ids[0]})
    assert prep.status_code == 200
    assert len(prep.json()["mapped_fields"]) >= 12
    assert "Profile Validation Confirmation" in prep.json()["missing_required"]
    assert "Phone" in prep.json()["missing_required"]

    # Validate profile & add phone -> now Direct Apply can proceed cleanly
    client.put("/api/v1/profile", headers=headers, json={"full_name": "Devansh Rao", "phone": "+919876543210", "is_validated": True})

    # Bulk Apply batch
    batch = client.post("/api/v1/batches", headers=headers, json={"job_ids": job_ids, "authorized": True})
    assert batch.status_code == 202
    b_data = batch.json()
    assert b_data["status"] == "completed"
    assert b_data["submitted_count"] + b_data["awaiting_action_count"] == len(job_ids)

    # Second batch on same jobs MUST prevent duplicates
    batch2 = client.post("/api/v1/batches", headers=headers, json={"job_ids": job_ids, "authorized": True})
    assert batch2.status_code == 202
    assert batch2.json()["skipped_count"] == len(job_ids)

    # AI Assistant respects relevance filter & resume optimizer works
    chat = client.post("/api/v1/assistant/chat", headers=headers, json={"message": "Find remote python internships"})
    assert chat.status_code == 200
    for sj in chat.json()["suggested_jobs"]:
        assert sj["title"] != "Mechanical Production Engineer"

    # Admin RBAC blocks non-admin candidate
    admin_res = client.get("/api/v1/admin/overview", headers=headers)
    assert admin_res.status_code == 403


def test_resume_tailoring_and_admin_override(client, db_session):
    from app.models.user import User

    cs_resume = "Sneha Iyer\nB.Tech Computer Science\nSkills: Python, FastAPI, Docker"
    headers, res_data = _setup_user_with_resume(client, "tailor@example.com", cs_resume)
    resume_id = res_data["id"]

    client.post("/api/v1/jobs/sync?adapter_key=mock_dev", headers=headers)
    feed = client.get("/api/v1/jobs/feed", headers=headers).json()["items"]
    target_job_id = feed[0]["id"]

    tailor = client.post(
        f"/api/v1/resumes/{resume_id}/tailor",
        headers=headers,
        json={"job_id": target_job_id},
    )
    assert tailor.status_code == 200
    assert "X-Request-ID" in tailor.headers
    assert tailor.json()["version_number"] == 2
    assert "Python" in tailor.json()["highlighted_verified_skills"]

    opt = client.post(f"/api/v1/resumes/{resume_id}/optimize", headers=headers, json={"job_id": target_job_id})
    assert opt.status_code == 200
    assert "ats_score" in opt.json()

    # Promote user to admin in DB and test admin overview & classification override
    user = db_session.query(User).filter(User.email == "tailor@example.com").first()
    user.role = "admin"
    db_session.commit()

    ov = client.get("/api/v1/admin/overview", headers=headers)
    assert ov.status_code == 200
    assert ov.json()["total_jobs"] >= 6
    assert len(ov.json()["sources"]) >= 77

    sources_resp = client.get("/api/v1/jobs/sources", headers=headers)
    assert sources_resp.status_code == 200
    assert len(sources_resp.json()) >= 77

    unc = client.get("/api/v1/jobs/unclassified", headers=headers).json()
    if unc:
        ov_cls = client.post(
            f"/api/v1/admin/jobs/{unc[0]['id']}/classify",
            headers=headers,
            json={"domain_slug": "business_management"},
        )
        assert ov_cls.status_code == 200
        assert ov_cls.json()["status"] == "admin_verified"
