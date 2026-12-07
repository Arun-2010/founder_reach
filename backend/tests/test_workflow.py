from concurrent.futures import ThreadPoolExecutor

from app.schemas import Critique, Dimensions, FounderView
from app.seed import DEMO_PROFILE
from app.services.email_quality import assess, draft_hash
from app.services.ollama_client import ModelUnavailable, ollama
from app.workflows.outreach_graph import generate
from app.workflows.outreach_nodes import ModelDraft


def context(client):
    founder = client.get("/api/founders/demo-orbit").json()
    return FounderView.model_validate(founder)


def test_graph_fallback_and_video(client):
    video = client.post("/api/videos", json={"title": "Project", "type": "project_demo", "url": "https://example.com/demo",
                                            "project_id": "booking-assistant", "duration_seconds": 90}).json()
    plain = client.post("/api/email/generate", json={"founder_id": "demo-orbit"}).json()
    assert plain["outcome"] == "ready_for_review"
    assert plain["engine_used"] == "template"
    assert plain["quality_report"]["mode"] == "rule_based"
    assert "https://" not in plain["body"]
    assert [entry["step"] for entry in plain["trace"]] == [
        "prepare_context", "select_evidence", "compose_draft", "insert_video", "validate_draft", "assess_quality", "finalize",
    ]
    payload = {"founder_id": "demo-orbit", "video_id": video["id"]}
    result = client.post("/api/email/generate", json=payload).json()
    again = client.post("/api/email/generate", json=payload).json()
    assert result["body"] == again["body"]
    assert result["body"].count(video["url"]) == 1
    assert result["body"].index(video["url"]) < result["body"].index("Thanks,")
    assert client.get("/api/outreach").json() == []


def test_graph_model_path_and_quality_arithmetic(client, monkeypatch):
    def model(schema, _instruction, data, **kwargs):
        if schema is ModelDraft:
            refs = kwargs["format_schema"]["properties"]["evidence_refs"]
            assert refs["minItems"] == 2
            assert refs["items"]["enum"] == list(data["facts"])
            return ModelDraft(
                subject="Orbitdesk and Booking Assistant",
                body="I built Booking Assistant for travel booking questions.",
                evidence_refs=["company-name", "candidate-project-title"],
            )
        assert schema is Critique
        assert data["subject"] == "Orbitdesk and Booking Assistant"
        return Critique(dimensions=Dimensions(personalization=90, company_relevance=92, proof_of_work=90, clarity=85, call_to_action=78),
                        suggestions=["Make the call to action more specific."], flags=[])
    monkeypatch.setattr(ollama, "structured", model)
    result = generate(DEMO_PROFILE, context(client), "auto", None)
    assert result.outcome == "ready_for_review"
    assert result.engine_used == "ollama"
    assert result.quality_report.mode == "ollama_hybrid"
    assert result.quality_report.overall == 88


def test_graph_repairs_at_most_once_and_exhausts(client, monkeypatch):
    def model(schema, *_args, **_kwargs):
        if schema is ModelDraft:
            return ModelDraft(subject="Bad\nBcc", body="Hi [Your name]", evidence_refs=["fake"])
        raise ModelUnavailable("unavailable")
    monkeypatch.setattr(ollama, "structured", model)
    founder = context(client)
    result = generate(DEMO_PROFILE, founder, "auto", None)
    assert result.repair_count == 1 and result.outcome == "ready_for_review"
    assert result.engine_used == "template"
    assert [entry.step for entry in result.trace].count("validate_draft") == 2
    bad = DEMO_PROFILE.model_copy(update={"name": "[Your name]"})
    blocked = generate(bad, founder, "auto", None)
    assert blocked.outcome == "needs_attention" and blocked.repair_count == 1
    assert blocked.quality_report is None
    assert blocked.trace[-1].step == "needs_attention"


def test_graph_repairs_model_text_with_an_extra_greeting(client, monkeypatch):
    def model(schema, *_args, **_kwargs):
        if schema is ModelDraft:
            return ModelDraft(
                subject="Orbitdesk and Booking Assistant",
                body=("Hi Demo,\n\nBooking Assistant uses RAG to answer travel questions. "
                      "Looking forward to hearing from you.\n\nThanks,\nDemo Candidate"),
                evidence_refs=["candidate-project-title", "company-name"],
            )
        raise ModelUnavailable("unavailable")

    monkeypatch.setattr(ollama, "structured", model)
    result = generate(DEMO_PROFILE, context(client), "auto", None)
    assert result.repair_count == 1
    assert result.engine_used == "template"
    assert result.outcome == "ready_for_review"
    assert result.body.startswith("Hi Rohan,")
    assert result.body.count("?") == 1


def test_parallel_requests_keep_separate_text(client):
    founder = context(client)
    names = ["Mira Test", "Omar Test", "Cleo Test"]
    with ThreadPoolExecutor(max_workers=3) as executor:
        items = list(executor.map(lambda name: generate(DEMO_PROFILE.model_copy(update={"name": name}), founder, "auto", None), names))
    for name, item in zip(names, items):
        assert name in item.body
        assert len([other for other in names if other in item.body]) == 1


def test_quality_staleness_and_model_error(client, monkeypatch):
    def unavailable(*_args, **_kwargs):
        raise ModelUnavailable("bad JSON")
    monkeypatch.setattr(ollama, "structured", unavailable)
    report = assess("S", "Would you be open to a call?", [], None)
    assert report.mode == "rule_based"
    assert report.draft_hash != draft_hash("S", "Different body", [], None)
    assert assess("S", "", [], None).status == "unavailable"
    assert assess("S", "Hi [your name]", [], None).overall <= 49
    created = client.post("/api/outreach", json={"founder_id": "demo-orbit", "subject": "S", "body": "Would you be open to a call?"}).json()
    payload = {"founder_id": "demo-orbit", "draft_id": created["id"], "subject": created["subject"], "body": created["body"]}
    refreshed = client.post("/api/email/quality", json=payload).json()
    original = {"subject": payload["subject"], "body": payload["body"]}
    saved = client.patch("/api/outreach/" + created["id"], json=original).json()
    assert saved["generation_metadata"]["quality_report"]["draft_hash"] == refreshed["draft_hash"]
    edited = client.patch("/api/outreach/" + created["id"], json={**original, "body": "Edited text."}).json()
    assert edited["generation_metadata"]["quality_report"] is None
