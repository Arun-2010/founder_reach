from typing import Literal, TypedDict

from ..schemas import Check, Evidence, FounderView, Profile, QualityReport, Strategy, Trace


class OutreachState(TypedDict, total=False):
    candidate: Profile
    founder: FounderView
    video: dict | None
    facts: list[Evidence]
    template_type: Strategy
    subject: str
    body_base: str
    body: str
    engine_used: Literal["ollama", "template"]
    evidence_refs: list[str]
    repair_count: int
    checks: list[Check]
    warnings: list[str]
    trace: list[Trace]
    quality_report: QualityReport
    fallback_reason: str | None
    outcome: Literal["ready_for_review", "needs_attention"]
