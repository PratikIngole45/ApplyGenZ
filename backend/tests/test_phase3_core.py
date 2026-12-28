def _register_and_login(client, email="alex@example.com", password="StrongPassword123!", full_name="Alex Sharma"):
    res = client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": password, "full_name": full_name},
    )
    assert res.status_code == 201, res.text
    tokens = res.json()
    return {"Authorization": f"Bearer {tokens['access_token']}"}, tokens


def test_health_endpoint(client):
    res = client.get("/api/v1/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["database"] == "connected"


def test_auth_register_login_refresh_and_guards(client):
    headers, tokens = _register_and_login(client)

    # Duplicate email rejected
    dup = client.post(
        "/api/v1/auth/register",
        json={"email": "alex@example.com", "password": "StrongPassword123!"},
    )
    assert dup.status_code == 409

    # Protected /me works
    me = client.get("/api/v1/auth/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["email"] == "alex@example.com"
    assert me.json()["role"] == "candidate"

    # Unauthenticated /me rejected
    unauth = client.get("/api/v1/auth/me")
    assert unauth.status_code == 401

    # Refresh token works
    ref = client.post("/api/v1/auth/refresh", json={"refresh_token": tokens["refresh_token"]})
    assert ref.status_code == 200
    assert "access_token" in ref.json()


def test_profile_crud_export_and_delete(client):
    headers, _ = _register_and_login(client, email="priya@example.com")

    # Update personal info
    upd = client.put(
        "/api/v1/profile",
        headers=headers,
        json={
            "full_name": "Priya Nair",
            "location": "Bengaluru, India",
            "github_url": "https://github.com/priya",
            "is_validated": True,
        },
    )
    assert upd.status_code == 200
    assert upd.json()["personal"]["location"] == "Bengaluru, India"

    # Add education & skills
    edu = client.put(
        "/api/v1/profile/education",
        headers=headers,
        json=[{"degree": "B.Tech", "branch": "Computer Science", "graduation_year": 2026, "cgpa": 8.9}],
    )
    assert edu.status_code == 200
    assert len(edu.json()["education"]) == 1

    skills = client.put(
        "/api/v1/profile/skills",
        headers=headers,
        json=[
            {"name": "Python", "category": "language"},
            {"name": "FastAPI", "category": "framework"},
        ],
    )
    assert skills.status_code == 200
    assert {s["name"] for s in skills.json()["skills"]} == {"Python", "FastAPI"}

    # Export data
    exp = client.get("/api/v1/profile/export", headers=headers)
    assert exp.status_code == 200
    assert exp.json()["email"] == "priya@example.com"

    # Delete account
    dlt = client.delete("/api/v1/profile", headers=headers)
    assert dlt.status_code == 200
    after = client.get("/api/v1/auth/me", headers=headers)
    assert after.status_code == 401


def test_resume_upload_validation_versioning_and_delete(client):
    headers, _ = _register_and_login(client, email="rohan@example.com")

    # Invalid file signature rejected
    bad = client.post(
        "/api/v1/resumes/upload",
        headers=headers,
        files={"file": ("malware.pdf", b"NOT_A_REAL_PDF", "application/pdf")},
    )
    assert bad.status_code == 400

    # Valid PDF upload
    pdf_bytes = b"%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF"
    up1 = client.post(
        "/api/v1/resumes/upload",
        headers=headers,
        data={"title": "SDE Resume", "set_as_primary": "true"},
        files={"file": ("sde_v1.pdf", pdf_bytes, "application/pdf")},
    )
    assert up1.status_code == 201
    resume_id = up1.json()["id"]
    assert up1.json()["is_primary"] is True
    assert len(up1.json()["versions"]) == 1

    # Upload v2 to same resume
    up2 = client.post(
        "/api/v1/resumes/upload",
        headers=headers,
        data={"resume_id": resume_id},
        files={"file": ("sde_v2.pdf", pdf_bytes + b"\n%v2", "application/pdf")},
    )
    assert up2.status_code == 201
    assert len(up2.json()["versions"]) == 2

    # Download works
    dl = client.get(f"/api/v1/resumes/{resume_id}/download", headers=headers)
    assert dl.status_code == 200
    assert dl.content.startswith(b"%PDF")

    # Delete works
    rem = client.delete(f"/api/v1/resumes/{resume_id}", headers=headers)
    assert rem.status_code == 200
    lst = client.get("/api/v1/resumes", headers=headers)
    assert lst.status_code == 200
    assert lst.json() == []
