from datetime import datetime, timezone

from sqlalchemy import JSON, ForeignKey, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .database import Base


def utcnow() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds")


class Candidate(Base):
    __tablename__ = "candidates"
    id: Mapped[str] = mapped_column(primary_key=True)
    is_demo: Mapped[bool]
    profile: Mapped[dict] = mapped_column(JSON, default=dict)
    updated_at: Mapped[str] = mapped_column(default=utcnow, onupdate=utcnow)


class Startup(Base):
    __tablename__ = "startups"
    id: Mapped[str] = mapped_column(primary_key=True)
    is_demo: Mapped[bool] = mapped_column(index=True)
    domain: Mapped[str | None]
    facts: Mapped[dict] = mapped_column(JSON)
    __table_args__ = (UniqueConstraint("is_demo", "domain"),)


class Founder(Base):
    __tablename__ = "founders"
    id: Mapped[str] = mapped_column(primary_key=True)
    startup_id: Mapped[str] = mapped_column(ForeignKey("startups.id"), index=True)
    is_demo: Mapped[bool]
    name_key: Mapped[str]
    facts: Mapped[dict] = mapped_column(JSON)
    startup: Mapped[Startup] = relationship()
    contact: Mapped["FounderContact | None"] = relationship()
    __table_args__ = (UniqueConstraint("startup_id", "name_key"),)


class FounderContact(Base):
    __tablename__ = "founder_contacts"
    founder_id: Mapped[str] = mapped_column(ForeignKey("founders.id"), primary_key=True)
    data: Mapped[dict] = mapped_column(JSON)


class Video(Base):
    __tablename__ = "videos"
    id: Mapped[str] = mapped_column(primary_key=True)
    candidate_id: Mapped[str] = mapped_column(ForeignKey("candidates.id"), index=True)
    data: Mapped[dict] = mapped_column(JSON)
    created_at: Mapped[str] = mapped_column(default=utcnow)
    updated_at: Mapped[str] = mapped_column(default=utcnow, onupdate=utcnow)


class SavedFounder(Base):
    __tablename__ = "saved_founders"
    candidate_id: Mapped[str] = mapped_column(ForeignKey("candidates.id"), primary_key=True)
    founder_id: Mapped[str] = mapped_column(ForeignKey("founders.id"), primary_key=True)
    created_at: Mapped[str] = mapped_column(default=utcnow)


class Outreach(Base):
    __tablename__ = "outreach"
    id: Mapped[str] = mapped_column(primary_key=True)
    candidate_id: Mapped[str] = mapped_column(ForeignKey("candidates.id"), index=True)
    founder_id: Mapped[str] = mapped_column(ForeignKey("founders.id"))
    subject: Mapped[str]
    body: Mapped[str]
    video_id: Mapped[str | None] = mapped_column(ForeignKey("videos.id", ondelete="SET NULL"))
    video_url_snapshot: Mapped[str | None]
    generation_metadata: Mapped[dict] = mapped_column(JSON, default=dict)
    evidence_snapshot: Mapped[list] = mapped_column(JSON, default=list)
    status: Mapped[str] = mapped_column(String(20), default="draft")
    actual_test_recipient: Mapped[str | None]
    transport: Mapped[str | None]
    created_at: Mapped[str] = mapped_column(default=utcnow)
    updated_at: Mapped[str] = mapped_column(default=utcnow, onupdate=utcnow)
    sent_at: Mapped[str | None]
    founder: Mapped[Founder] = relationship()
    attempts: Mapped[list["SendAttempt"]] = relationship(order_by="SendAttempt.created_at")


class SendAttempt(Base):
    __tablename__ = "send_attempts"
    id: Mapped[str] = mapped_column(primary_key=True)
    outreach_id: Mapped[str] = mapped_column(ForeignKey("outreach.id", ondelete="CASCADE"), index=True)
    idempotency_key: Mapped[str] = mapped_column(unique=True)
    transport: Mapped[str]
    actual_recipient: Mapped[str]
    outcome: Mapped[str]
    sanitized_error: Mapped[str | None]
    created_at: Mapped[str] = mapped_column(default=utcnow)
