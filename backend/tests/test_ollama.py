import json

import httpx
import pytest

from app.config import settings
from app.schemas import Critique, QualityReport
from app.services.email_quality import assess
from app.services.ollama_client import ModelUnavailable, ollama
from app.workflows.outreach_nodes import ModelDraft


def test_local_ollama_http_contract_and_malformed_json(monkeypatch):
    monkeypatch.setattr(settings, "llm_enabled", True)
    close_calls = []

    def endpoint(request):
        assert request.url.host == "127.0.0.1"
        close_calls.append(request.url.path)
        if request.url.path == "/api/tags":
            return httpx.Response(200, json={"models": [{"name": settings.ollama_model}]})
        data = json.loads(request.content)
        assert request.url.path == "/api/chat" and request.method == "POST"
        assert data["model"] == settings.ollama_model
        assert data["stream"] is False and data["format"]["type"] == "object"
        if data["format"]["title"] == "ModelDraft":
            response = {"subject": "A grounded draft", "body": "Would you be open to a call?", "evidence_refs": []}
        else:
            assert data["format"]["title"] == Critique.__name__
            assert json.loads(data["messages"][1]["content"])["subject"] == "A grounded draft"
            response = {"dimensions": {"personalization": 120}, "suggestions": [], "flags": []}
        return httpx.Response(200, json={"message": {"content": json.dumps(response)}})

    client = httpx.Client
    monkeypatch.setattr(httpx, "Client", lambda **kwargs: client(transport=httpx.MockTransport(endpoint), **kwargs))
    assert ollama.readiness() == "ready"
    draft = ollama.structured(ModelDraft, "Draft an email", {"facts": []})
    assert draft.subject == "A grounded draft"
    with pytest.raises(ModelUnavailable):
        ollama.structured(Critique, "Critique an email", {"subject": draft.subject})
    report = assess(draft.subject, draft.body, [], None)
    assert isinstance(report, QualityReport) and report.mode == "rule_based"
    assert close_calls == ["/api/tags", "/api/chat", "/api/chat", "/api/chat"]
