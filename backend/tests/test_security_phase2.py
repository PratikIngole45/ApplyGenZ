import pytest

from app.core.config import Settings
from app.modules.bulk_apply.worker import is_safe_public_url
from app.modules.resumes.storage import read_resume_object


def _register(client, email: str):
    res = client.post("/api/v1/auth/register", json={"email": email, "password": "StrongPassword123!"})
    assert res.status_code == 201
    data = res.json()
    return {"Authorization": f"Bearer {data['access_token']}"}, data


def test_visitor_and_idor_isolation_user_a_vs_user_b(client):
    # Visitor blocked
    for ep in ["/api/v1/profile", "/api/v1/resumes", "/api/v1/jobs/feed", "/api/v1/applications", "/api/v1/batches", "/api/v1/admin/overview"]:
        assert client.get(ep).status_code == 401

    headers_a, _ = _register(client, "usera@example.com")
    headers_b, _ = _register(client, "userb@example.com")

    # User A uploads a resume
    pdf = b"%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF"
    up = client.post(
        "/api/v1/resumes/upload",
        headers=headers_a,
        data={"title": "A Resume", "set_as_primary": "true"},
        files={"file": ("a.pdf", pdf, "application/pdf")},
    )
    assert up.status_code == 201
    rid = up.json()["id"]

    # User B cannot read, download, set-primary, or delete User A's resume
    assert client.get(f"/api/v1/resumes/{rid}", headers=headers_b).status_code == 404
    assert client.get(f"/api/v1/resumes/{rid}/download", headers=headers_b).status_code == 404
    assert client.post(f"/api/v1/resumes/{rid}/set-primary", headers=headers_b).status_code == 404
    assert client.delete(f"/api/v1/resumes/{rid}", headers=headers_b).status_code == 404

    # User B cannot reach admin endpoints
    assert client.get("/api/v1/admin/overview", headers=headers_b).status_code == 403


def test_logout_revokes_access_token_and_refresh_rotates(client):
    headers, tokens = _register(client, "logout@example.com")
    assert client.get("/api/v1/auth/me", headers=headers).status_code == 200

    # Logout revokes current access token
    assert client.post("/api/v1/auth/logout", headers=headers).status_code == 200
    assert client.get("/api/v1/auth/me", headers=headers).status_code == 401

    # Refresh rotates and revokes old refresh token
    r1 = client.post("/api/v1/auth/refresh", json={"refresh_token": tokens["refresh_token"]})
    assert r1.status_code == 200
    r2 = client.post("/api/v1/auth/refresh", json={"refresh_token": tokens["refresh_token"]})
    assert r2.status_code == 401


def test_login_bruteforce_lockout(client):
    _register(client, "brute@example.com")
    for _ in range(5):
        r = client.post("/api/v1/auth/login", json={"email": "brute@example.com", "password": "WrongPassword!"})
        assert r.status_code == 401
    locked = client.post("/api/v1/auth/login", json={"email": "brute@example.com", "password": "WrongPassword!"})
    assert locked.status_code == 429


def test_ssrf_path_traversal_headers_and_input_validation(client):
    # SSRF guard
    assert is_safe_public_url("http://127.0.0.1:8000/admin") is False
    assert is_safe_public_url("http://169.254.169.254/latest/meta-data/") is False
    assert is_safe_public_url("file:///etc/passwd") is False

    # Path traversal guard
    with pytest.raises(ValueError):
        read_resume_object("../../.env")

    # Production secret validation
    with pytest.raises(ValueError):
        Settings(ENV="production", JWT_SECRET_KEY="", ENCRYPTION_KEY="")

    # Security headers & input validation
    headers, _ = _register(client, "sec@example.com")
    health = client.get("/api/v1/health")
    assert health.headers["X-Content-Type-Options"] == "nosniff"
    assert health.headers["X-Frame-Options"] == "DENY"
    assert "Content-Security-Policy" in health.headers

    # Oversized chat message rejected
    bad_chat = client.post("/api/v1/assistant/chat", headers=headers, json={"message": "a" * 2001})
    assert bad_chat.status_code == 422
