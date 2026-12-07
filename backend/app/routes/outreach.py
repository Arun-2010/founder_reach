from collections import OrderedDict
from threading import Lock
from uuid import uuid4

from fastapi import APIRouter, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from ..models import Outreach, SendAttempt, utcnow
from ..schemas import (AttemptView, DraftInput, EmailText, GenerateInput, Generated, OutreachView,
                       Profile, QualityInput, QualityReport, SendInput, StatusInput)
from ..services.email_quality import assess, draft_hash
from ..services.email_text import check_draft
from ..services.smtp import configuration, deliver
from ..workflows.outreach_graph import generate
from ..workflows.outreach_nodes import context_facts
from .dependencies import Db, Workspace, begin_write, get_founder, get_video, video_view

router = APIRouter()
_reports: OrderedDict[tuple[str, str], dict] = OrderedDict()
_generations: OrderedDict[tuple[str, str], dict] = OrderedDict()
_cache_lock = Lock()


def remember(cache, key, value):
    with _cache_lock:
        cache[key] = value
        cache.move_to_end(key)
        if len(cache) > 128:
            cache.popitem(last=False)


def cached(cache, key):
    with _cache_lock:
        return cache.get(key)


def video_context(db, candidate, ident):
    return video_view(get_video(db, candidate, ident)).model_dump() if ident else None


def item_for(db, candidate, ident):
    item = db.get(Outreach, ident)
    if not item or item.candidate_id != candidate.id:
        raise HTTPException(404, "Outreach item was not found in this workspace")
    return item


def view(item, metadata=None):
    return OutreachView(
        id=item.id, founder_id=item.founder_id, founder_name=item.founder.facts["name"],
        company_name=item.founder.startup.facts["name"], subject=item.subject, body=item.body,
        video_id=item.video_id, video_url_snapshot=item.video_url_snapshot, evidence_snapshot=item.evidence_snapshot,
        generation_metadata=metadata if metadata is not None else item.generation_metadata, status=item.status,
        actual_test_recipient=item.actual_test_recipient, transport=item.transport, created_at=item.created_at,
        updated_at=item.updated_at, sent_at=item.sent_at,
        attempts=[AttemptView.model_validate(attempt, from_attributes=True) for attempt in item.attempts],
    )


@router.post("/email/generate", response_model=Generated)
def generate_email(payload: GenerateInput, db: Db, candidate: Workspace):
    profile = Profile.model_validate(candidate.profile)
    if not profile.name:
        raise HTTPException(422, "Confirm your profile before generating an email")
    founder = get_founder(db, candidate, payload.founder_id)
    video = video_context(db, candidate, payload.video_id)
    workspace_id = candidate.id
    db.rollback()
    result = generate(profile, founder, payload.template_type, video)
    if result.quality_report:
        report = result.quality_report.model_dump()
        key = (workspace_id, result.quality_report.draft_hash)
        remember(_reports, key, report)
        remember(_generations, key, result.model_dump(exclude={"subject", "body", "evidence", "quality_report"}))
    return result


@router.post("/email/quality", response_model=QualityReport)
def recheck(payload: QualityInput, db: Db, candidate: Workspace):
    if payload.draft_id and item_for(db, candidate, payload.draft_id).founder_id != payload.founder_id:
        raise HTTPException(422, "The draft is for another founder")
    founder = get_founder(db, candidate, payload.founder_id)
    facts = [fact.model_dump() for fact in context_facts(Profile.model_validate(candidate.profile), founder)]
    video = video_context(db, candidate, payload.video_id)
    workspace_id = candidate.id
    db.rollback()
    report = assess(payload.subject, payload.body, facts, video)
    remember(_reports, (workspace_id, report.draft_hash), report.model_dump())
    return report


def validate_text(subject, body, video_url):
    failures = [check.detail for check in check_draft(subject, body, video_url) if not check.passed]
    if failures:
        raise HTTPException(422, " ".join(failures))


def apply_draft(db, candidate, item, payload):
    founder = get_founder(db, candidate, item.founder_id)
    video = video_context(db, candidate, payload.video_id)
    snapshot = video["url"] if video else None
    if not video and not item.video_id and item.video_url_snapshot and item.video_url_snapshot in payload.body:
        snapshot = item.video_url_snapshot
    validate_text(payload.subject, payload.body, snapshot)
    facts = [fact.model_dump() for fact in context_facts(Profile.model_validate(candidate.profile), founder)]
    digest = draft_hash(payload.subject, payload.body, facts, video)
    key = (candidate.id, digest)
    existing = item.generation_metadata or {}
    generation = cached(_generations, key)
    if generation is None and existing.get("content_hash") == digest:
        generation = {k: v for k, v in existing.items() if k not in {"quality_report", "content_hash"}}
    if generation is None:
        generation = {"user_edited": True}
    report = cached(_reports, key)
    if report is None and existing.get("content_hash") == digest:
        report = existing.get("quality_report")
    item.generation_metadata = {**generation, "content_hash": digest, "quality_report": report}
    item.evidence_snapshot = facts
    item.subject = payload.subject
    item.body = payload.body
    item.video_id = payload.video_id
    item.video_url_snapshot = snapshot


def ensure_mutable(item):
    if any(attempt.outcome in {"pending", "unknown"} for attempt in item.attempts):
        raise HTTPException(409, "A test send is in progress or its result is uncertain. Check the test inbox first.")


@router.get("/outreach", response_model=list[OutreachView])
def list_outreach(db: Db, candidate: Workspace):
    query = select(Outreach).where(Outreach.candidate_id == candidate.id).options(
        selectinload(Outreach.founder), selectinload(Outreach.attempts)).order_by(Outreach.updated_at.desc(), Outreach.id)
    return [view(item) for item in db.scalars(query)]


@router.get("/outreach/{ident}", response_model=OutreachView)
def get_outreach(ident: str, db: Db, candidate: Workspace):
    item = item_for(db, candidate, ident)
    if item.status != "draft" or not item.generation_metadata.get("quality_report"):
        return view(item)
    founder = get_founder(db, candidate, item.founder_id)
    facts = [fact.model_dump() for fact in context_facts(Profile.model_validate(candidate.profile), founder)]
    video = video_context(db, candidate, item.video_id)
    digest = draft_hash(item.subject, item.body, facts, video)
    metadata = item.generation_metadata
    if metadata["quality_report"].get("draft_hash") != digest:
        metadata = {**metadata, "quality_report": None}
    return view(item, metadata)


@router.post("/outreach", response_model=OutreachView, status_code=201)
def create_draft(payload: DraftInput, db: Db, candidate: Workspace):
    begin_write(db)
    item = Outreach(id=uuid4().hex, candidate_id=candidate.id, founder_id=payload.founder_id)
    apply_draft(db, candidate, item, payload)
    db.add(item)
    db.commit()
    return view(item)


@router.patch("/outreach/{ident}", response_model=OutreachView)
def update_draft(ident: str, payload: EmailText, db: Db, candidate: Workspace):
    begin_write(db)
    item = item_for(db, candidate, ident)
    ensure_mutable(item)
    if item.status != "draft":
        raise HTTPException(409, "Only drafts can be edited")
    apply_draft(db, candidate, item, payload)
    db.commit()
    return view(item)


@router.patch("/outreach/{ident}/status", response_model=OutreachView)
def change_status(ident: str, payload: StatusInput, db: Db, candidate: Workspace):
    begin_write(db)
    item = item_for(db, candidate, ident)
    ensure_mutable(item)
    item.status = payload.status
    db.commit()
    return view(item)


@router.delete("/outreach/{ident}", status_code=204)
def delete_outreach(ident: str, db: Db, candidate: Workspace):
    begin_write(db)
    item = item_for(db, candidate, ident)
    if any(attempt.outcome == "pending" for attempt in item.attempts):
        raise HTTPException(409, "Wait for the in-progress test send before deleting this item")
    db.delete(item)
    db.commit()


def attempt_result(item, attempt):
    return {"id": item.id, "status": item.status, "outcome": attempt.outcome, "transport": attempt.transport,
            "recipient": attempt.actual_recipient, "detail": attempt.sanitized_error}


@router.post("/outreach/{ident}/test-send")
def send_test(ident: str, payload: SendInput, db: Db, candidate: Workspace):
    begin_write(db)
    item = item_for(db, candidate, ident)
    prior = db.scalar(select(SendAttempt).where(SendAttempt.idempotency_key == payload.idempotency_key))
    if prior:
        if prior.outreach_id != item.id:
            raise HTTPException(409, "This send request key is already in use")
        return attempt_result(item, prior)
    ensure_mutable(item)
    if item.status != "draft" or item.sent_at:
        raise HTTPException(409, "This message is no longer eligible for a test send")
    validate_text(item.subject, item.body, item.video_url_snapshot)
    config = configuration()
    if not config:
        raise HTTPException(503, "Test sending is disabled. Configure Mailpit or an authorized self-test SMTP inbox.")
    contact = item.founder.contact
    if contact and (contact.data.get("email") or "").casefold() == config.recipient.casefold():
        raise HTTPException(409, "The configured test inbox matches the intended contact. Configure a different inbox.")
    attempt = SendAttempt(id=uuid4().hex, outreach_id=item.id, idempotency_key=payload.idempotency_key,
                          transport=config.mode, actual_recipient=config.recipient, outcome="pending")
    db.add(attempt)
    subject, body = item.subject, item.body
    db.commit()
    outcome, detail = deliver(config, subject, body)
    attempt.outcome = outcome
    attempt.sanitized_error = detail
    if outcome in {"captured", "accepted"}:
        item.status = "test_sent"
        item.actual_test_recipient = config.recipient
        item.transport = config.mode
        item.sent_at = utcnow()
    db.commit()
    return attempt_result(item, attempt)
