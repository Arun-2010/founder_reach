import csv
import smtplib

import pymupdf
import pytest
from sqlalchemy import select

from app import database, seed
from app.config import settings
from app.models import Founder
from app.schemas import FounderFacts, Profile, Project, StartupFacts
from app.services.parser import MAX_BYTES, extract_pdf
from app.services.ranking import extract_skills, rank, startup_text


def test_pdf_upload_and_manual_confirmation(client):
    with pymupdf.open() as pdf:
        page = pdf.new_page()
        page.insert_text((50, 50), "Maya Patel\nSkills\nPython, JavaScript\nProjects\nBooking CLI: A Python booking utility\nEducation\nB.Tech")
        payload = pdf.tobytes()
    local = {"X-Workspace": "local"}
    parsed = client.post("/api/profile/parse", headers=local, files={"file": ("resume.pdf", payload, "application/pdf")})
    assert parsed.status_code == 200
    result = parsed.json()
    assert result["draft"]["name"] == "Maya Patel"
    assert "JavaScript" in result["draft"]["skills"] and "Java" not in result["draft"]["skills"]
    assert client.get("/api/profile", headers=local).json()["name"] == ""
    assert client.put("/api/profile", headers=local, json=result["draft"]).status_code == 200
    assert client.get("/api/profile", headers=local).json()["name"] == "Maya Patel"
    assert client.get("/api/profile").json()["name"] == "Demo Candidate"
    assert client.post("/api/profile/parse", files={"file": ("broken.pdf", b"%PDF-broken", "application/pdf")}).status_code == 422
    with pymupdf.open() as pdf:
        pdf.new_page()
        with pytest.raises(ValueError, match="No readable text"):
            extract_pdf("blank.pdf", "application/pdf", pdf.tobytes())
    with pytest.raises(ValueError, match="5 MB"):
        extract_pdf("large.pdf", "application/pdf", b"%PDF-" + b"x" * MAX_BYTES)


def test_match_missing_data_and_monotonicity():
    founder = FounderFacts(name="Example Person")
    company = StartupFacts(name="Example Company", description="Python retrieval pipelines", technology_tags=["Python"])
    texts = (startup_text(company),)
    assert rank(Profile(), company, founder, 0, texts).score is None
    low = rank(Profile(skills=["Java"]), company, founder, 0, texts)
    high = rank(Profile(skills=["Python"]), company, founder, 0, texts)
    better = rank(Profile(skills=["Python"], projects=[Project(title="Pipeline", description="Python retrieval pipelines")]), company, founder, 0, texts)
    assert low.score < high.score < better.score
    assert high.coverage == .3
    assert extract_skills("JavaScript C++ C# React") == ["JavaScript", "C++", "C#", "React"]


def test_csv_import_is_idempotent_and_bookmarks_are_isolated(client, tmp_path):
    header = (seed.Path(__file__).parents[1] / "data" / "curated-template.csv").read_text().strip().split(",")
    path = tmp_path / "sample.csv"
    with path.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, header)
        writer.writeheader()
        writer.writerow({"startup_id": "sample", "company_name": "Synthetic Sample", "website": "https://example.com",
                         "industry": "Applied AI", "product_description": "Fixture for import", "company_source_url": "https://example.com/about",
                         "founder_name": "Synthetic Test", "founder_title": "Founder", "founder_source_url": "https://example.com/team",
                         "checked_at": "2026-12-06"})
    with database.SessionLocal() as session:
        assert seed.import_csv(session, path) == 1
        assert seed.import_csv(session, path) == 1
        assert len(session.scalars(select(Founder).where(Founder.is_demo.is_(False))).all()) == 1
    local = {"X-Workspace": "local"}
    assert client.get("/api/founders", headers=local).json()[0]["startup"]["source_urls"][0]["url"] == "https://example.com/about"
    assert client.get("/api/founders/demo-orbit", headers=local).status_code == 404
    assert client.post("/api/founders/demo-orbit/save").status_code == 204
    assert client.get("/api/dashboard").json()["saved"] == 1
    assert client.get("/api/dashboard", headers=local).json()["saved"] == 0


def test_video_validation_and_snapshot(client):
    for invalid in ["http://example.com/demo", "https://127.0.0.1/demo", "https://example.com@another.example/demo",
                    "https://10.0.0.4/demo", "https://localhost/demo", "javascript:alert(1)"]:
        assert client.post("/api/videos", json={"title": "Link", "type": "intro", "url": invalid}).status_code == 422
    video = client.post("/api/videos", json={"title": "Link", "type": "intro", "url": "https://example.com/pitch"}).json()
    draft = client.post("/api/outreach", json={"founder_id": "demo-orbit", "subject": "Intro",
                                             "body": "Intro video: https://example.com/pitch", "video_id": video["id"]}).json()
    assert client.delete("/api/videos/" + video["id"]).status_code == 204
    result = client.get("/api/outreach/" + draft["id"]).json()
    assert result["video_id"] is None and result["video_url_snapshot"] == video["url"]


def test_test_send_envelope_status_and_idempotency(client, monkeypatch):
    draft = client.post("/api/outreach", json={"founder_id": "demo-orbit", "subject": "Intro", "body": "Test only"}).json()
    path = "/api/outreach/" + draft["id"] + "/test-send"
    key = {"idempotency_key": "first-attempt"}
    assert client.post(path, json=key).status_code == 503
    assert client.post(path, json={**key, "recipient": "unapproved@example.com"}).status_code == 422
    monkeypatch.setattr(settings, "mail_mode", "mailpit")
    monkeypatch.setattr(settings, "smtp_host", "127.0.0.1")
    monkeypatch.setattr(settings, "test_email_to", "capture@example.test")
    calls = []

    class SMTP:
        def __init__(self, host, port, timeout):
            assert host == "127.0.0.1"
        def send_message(self, message, from_addr, to_addrs):
            calls.append((message, to_addrs))
            if len(calls) == 1:
                raise smtplib.SMTPRecipientsRefused({})
            return {}
        def close(self):
            pass

    monkeypatch.setattr(smtplib, "SMTP", SMTP)
    assert client.post(path, json=key).json()["outcome"] == "failed"
    assert client.post(path, json=key).json()["outcome"] == "failed"
    assert client.get("/api/outreach/" + draft["id"]).json()["status"] == "draft"
    second = {"idempotency_key": "second-attempt"}
    assert client.post(path, json=second).json()["outcome"] == "captured"
    assert client.post(path, json=second).json()["outcome"] == "captured"
    assert len(calls) == 2
    message, recipients = calls[-1]
    assert recipients == ["capture@example.test"]
    assert message["Subject"] == "[TEST] Intro" and not message["Cc"] and not message["Bcc"]
    assert client.get("/api/dashboard").json()["test_sent"] == 1
    assert client.patch("/api/outreach/" + draft["id"] + "/status", json={"status": "replied"}).json()["status"] == "replied"
    assert client.get("/api/dashboard").json()["test_sent"] == 1
    assert client.post("/api/settings/reset-demo").status_code == 204
    assert client.get("/api/dashboard").json()["test_sent"] == 0
