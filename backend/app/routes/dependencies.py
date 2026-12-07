from typing import Annotated, Literal

from fastapi import Depends, Header, HTTPException
from sqlalchemy import delete, select, text
from sqlalchemy.orm import Session, selectinload

from ..database import get_db
from ..models import Candidate, Founder, Outreach, SavedFounder, Video
from ..schemas import Contact, FounderFacts, FounderView, Profile, StartupFacts, VideoView
from ..services.ranking import rank, startup_text

Db = Annotated[Session, Depends(get_db)]
Mode = Annotated[Literal["local", "demo"], Header(alias="X-Workspace")]


def workspace(db: Db, x_workspace: Mode = "local") -> Candidate:
    candidate = db.get(Candidate, x_workspace)
    if candidate is None:
        raise HTTPException(503, "Workspace hasn’t been initialized")
    return candidate


Workspace = Annotated[Candidate, Depends(workspace)]


def begin_write(db: Session):
    # End the read snapshot opened by the workspace dependency before taking the write lock.
    db.rollback()
    db.execute(text("BEGIN IMMEDIATE"))


def founder_rows(db: Session, candidate: Candidate):
    return db.scalars(select(Founder).options(selectinload(Founder.startup), selectinload(Founder.contact))
                      .where(Founder.is_demo == candidate.is_demo).order_by(Founder.id)).all()


def ranked(db: Session, candidate: Candidate, only: str | None = None):
    rows = founder_rows(db, candidate)
    startups = {row.startup_id: StartupFacts.model_validate(row.startup.facts) for row in rows}
    keys = {key: index for index, key in enumerate(startups)}
    corpus = tuple(startup_text(company) for company in startups.values())
    saved = set(db.scalars(select(SavedFounder.founder_id).where(SavedFounder.candidate_id == candidate.id)))
    profile = Profile.model_validate(candidate.profile)
    result = []
    for row in rows:
        if only and row.id != only:
            continue
        founder = FounderFacts.model_validate(row.facts)
        company = startups[row.startup_id]
        match = rank(profile, company, founder, keys[row.startup_id], corpus)
        result.append(FounderView(**founder.model_dump(), id=row.id, is_demo=row.is_demo, startup=company,
                                  contact=Contact.model_validate(row.contact.data) if row.contact else Contact(),
                                  match=match, saved=row.id in saved))
    return sorted(result, key=lambda item: (-(item.match.score if item.match.score is not None else -1), item.id))


def get_founder(db: Session, candidate: Candidate, ident: str):
    result = ranked(db, candidate, ident)
    if not result:
        raise HTTPException(404, "Founder was not found in this workspace")
    return result[0]


def get_video(db: Session, candidate: Candidate, ident: str) -> Video:
    item = db.get(Video, ident)
    if not item or item.candidate_id != candidate.id:
        raise HTTPException(404, "Video was not found in this workspace")
    return item


def video_view(item: Video):
    return VideoView(id=item.id, created_at=item.created_at, updated_at=item.updated_at, **item.data)


def reset_workspace(db: Session, candidate: Candidate):
    db.execute(delete(Outreach).where(Outreach.candidate_id == candidate.id))
    db.execute(delete(SavedFounder).where(SavedFounder.candidate_id == candidate.id))
    db.execute(delete(Video).where(Video.candidate_id == candidate.id))
