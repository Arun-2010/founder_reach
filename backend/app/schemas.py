import ipaddress
import re
from typing import Annotated, Literal
from urllib.parse import urlsplit
from uuid import uuid4

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator, model_validator

Short = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=160)]
Line = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)]
Id = Annotated[str, StringConstraints(pattern=r"^[a-zA-Z0-9_-]{1,100}$")]
Strategy = Literal["auto", "project_alignment", "shared_background", "industry_interest", "skills_alignment", "neutral"]


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


def public_https(value: str) -> str:
    if len(value) > 2048 or re.search(r"[\x00-\x20\x7f\\]", value):
        raise ValueError("Use a valid public HTTPS URL")
    url = urlsplit(value)
    host = (url.hostname or "").rstrip(".").lower()
    if url.scheme != "https" or not host or url.username is not None or url.password is not None:
        raise ValueError("Use a public HTTPS URL without credentials")
    try:
        addr = ipaddress.ip_address(host)
    except ValueError:
        labels = host.split(".")
        if (len(labels) < 2 or not labels[-1].isalpha() or host.endswith((".localhost", ".local", ".internal", ".home", ".lan"))
                or not all(re.fullmatch(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?", part) for part in labels)):
            raise ValueError("Use a public HTTPS host") from None
    else:
        if not addr.is_global or addr.is_multicast:
            raise ValueError("Private network URLs cannot be shared")
    if url.port is not None and not 1 <= url.port <= 65535:
        raise ValueError("Invalid URL port")
    return value


class Project(Strict):
    id: Id = Field(default_factory=lambda: uuid4().hex)
    title: Short
    description: str = Field("", max_length=1200)
    tags: list[Short] = Field(default_factory=list, max_length=30)
    url: str | None = None

    @field_validator("url")
    @classmethod
    def validate_project_url(cls, value):
        return public_https(value) if value else None


class Profile(Strict):
    name: str = Field("", max_length=140)
    email: str | None = Field(None, max_length=254)
    summary: str = Field("", max_length=2400)
    education: list[Line] = Field(default_factory=list, max_length=30)
    experience: list[Line] = Field(default_factory=list, max_length=30)
    skills: list[Short] = Field(default_factory=list, max_length=60)
    projects: list[Project] = Field(default_factory=list, max_length=25)
    interests: list[Short] = Field(default_factory=list, max_length=30)
    preferred_roles: list[Short] = Field(default_factory=list, max_length=30)
    preferred_locations: list[Short] = Field(default_factory=list, max_length=30)
    preferred_industries: list[Short] = Field(default_factory=list, max_length=30)

    @field_validator("name")
    @classmethod
    def clean_name(cls, value: str):
        return " ".join(value.split())

    @field_validator("email")
    @classmethod
    def validate_email(cls, value):
        if not value:
            return None
        from email_validator import validate_email
        return validate_email(value, check_deliverability=False, test_environment=True).normalized

    @model_validator(mode="after")
    def distinct_projects(self):
        if len({project.id for project in self.projects}) != len(self.projects):
            raise ValueError("Project IDs must be unique")
        return self


class ResumeText(Strict):
    text: str = Field(min_length=20, max_length=24000)


class ParsedResume(Strict):
    draft: Profile
    warnings: list[str]
    missing: list[str]
    engine: Literal["ollama", "deterministic"]


class VideoInput(Strict):
    title: Short
    type: Literal["intro", "project_demo"]
    project_id: Id | None = None
    url: str
    duration_seconds: int | None = Field(None, ge=1, le=7200)

    @field_validator("url")
    @classmethod
    def validate_url(cls, value: str):
        return public_https(value)


class VideoView(VideoInput):
    id: Id
    created_at: str
    updated_at: str


class Source(Strict):
    url: str
    checked_at: str
    label: str


class StartupFacts(Strict):
    name: Short
    website: str | None = None
    industry: str = ""
    location: str = ""
    description: str = ""
    product: str = ""
    product_tags: list[str] = Field(default_factory=list)
    technology_tags: list[str] = Field(default_factory=list)
    source_urls: list[Source] = Field(default_factory=list)
    checked_at: str | None = None


class FounderFacts(Strict):
    name: Short
    title: str = ""
    background: str = ""
    education: list[str] = Field(default_factory=list)
    past_companies: list[str] = Field(default_factory=list)
    professional_profile_url: str | None = None
    source_urls: list[Source] = Field(default_factory=list)
    checked_at: str | None = None


class Contact(Strict):
    email: str | None = None
    source_url: str | None = None
    provenance: Literal["public_listed", "unknown"] = "unknown"
    ownership: Literal["founder", "company", "unknown"] = "unknown"
    syntax_status: str = "unknown"
    domain_status: str = "unknown"
    mailbox_status: Literal["unknown"] = "unknown"
    checked_at: str | None = None
    notes: str = ""


class Component(Strict):
    key: str
    label: str
    weight: int
    value: float | None
    evidence: str = ""
    source: Source | None = None


class Match(Strict):
    score: float | None
    raw_score: float | None
    coverage: float
    components: list[Component]
    reasons: list[str]
    project_id: Id | None = None


class FounderView(FounderFacts):
    id: Id
    is_demo: bool
    startup: StartupFacts
    contact: Contact
    match: Match
    saved: bool


class GenerateInput(Strict):
    founder_id: Id
    template_type: Strategy = "auto"
    video_id: Id | None = None


class EmailText(Strict):
    subject: str = Field(max_length=180)
    body: str = Field(max_length=8000)
    video_id: Id | None = None


class QualityInput(EmailText):
    founder_id: Id
    draft_id: Id | None = None


class Check(Strict):
    code: str
    passed: bool
    repairable: bool = True
    detail: str = ""


class Trace(Strict):
    step: str
    outcome: str


class Evidence(Strict):
    id: str
    kind: Literal["candidate", "company", "founder", "match"]
    text: str
    source: Source | None = None


class Flag(Strict):
    excerpt: Annotated[str, StringConstraints(min_length=1, max_length=180, strip_whitespace=True)]
    reason: Annotated[str, StringConstraints(min_length=1, max_length=220, strip_whitespace=True)]


Score = Annotated[int, Field(ge=0, le=100, strict=True)]


class Dimensions(Strict):
    personalization: Score
    company_relevance: Score
    proof_of_work: Score
    clarity: Score
    call_to_action: Score


class Critique(Strict):
    dimensions: Dimensions
    suggestions: list[Annotated[str, StringConstraints(min_length=1, max_length=220, strip_whitespace=True)]] = Field(max_length=3)
    flags: list[Flag] = Field(max_length=5)


class QualityReport(Strict):
    status: Literal["scored", "unavailable"]
    mode: Literal["ollama_hybrid", "rule_based"]
    overall: int | None = None
    dimensions: Dimensions | None = None
    suggestions: list[str] = Field(default_factory=list)
    flags: list[Flag] = Field(default_factory=list)
    draft_hash: str
    rubric_version: Literal["1"] = "1"


class Generated(Strict):
    subject: str
    body: str
    outcome: Literal["ready_for_review", "needs_attention"]
    engine_used: Literal["ollama", "template"]
    template_type: Strategy
    evidence: list[Evidence]
    evidence_refs: list[str]
    checks: list[Check]
    repair_count: int
    warnings: list[str]
    trace: list[Trace]
    graph_version: Literal["1"] = "1"
    quality_report: QualityReport | None = None
    fallback_reason: str | None = None


class DraftInput(EmailText):
    founder_id: Id


class StatusInput(Strict):
    status: Literal["follow_up", "replied"]


class SendInput(Strict):
    idempotency_key: Annotated[str, StringConstraints(pattern=r"^[a-zA-Z0-9_-]{8,100}$")]


class AttemptView(Strict):
    id: str
    transport: str
    actual_recipient: str
    outcome: str
    sanitized_error: str | None
    created_at: str


class OutreachView(Strict):
    id: Id
    founder_id: Id
    founder_name: str
    company_name: str
    subject: str
    body: str
    video_id: Id | None
    video_url_snapshot: str | None
    evidence_snapshot: list[Evidence]
    generation_metadata: dict
    status: Literal["draft", "test_sent", "follow_up", "replied"]
    actual_test_recipient: str | None
    transport: str | None
    created_at: str
    updated_at: str
    sent_at: str | None
    attempts: list[AttemptView]
