from fastapi import APIRouter, HTTPException
from sqlalchemy.dialects.sqlite import insert

from ..models import Founder, SavedFounder
from ..schemas import FounderView
from .dependencies import Db, Workspace, get_founder, ranked

router = APIRouter(prefix="/founders")


@router.get("", response_model=list[FounderView])
def list_founders(db: Db, candidate: Workspace):
    return ranked(db, candidate)


@router.get("/{ident}", response_model=FounderView)
def founder_details(ident: str, db: Db, candidate: Workspace):
    return get_founder(db, candidate, ident)


@router.post("/{ident}/save", status_code=204)
def save_founder(ident: str, db: Db, candidate: Workspace):
    row = db.get(Founder, ident)
    if not row or row.is_demo != candidate.is_demo:
        raise HTTPException(404, "Founder was not found in this workspace")
    db.execute(insert(SavedFounder).values(candidate_id=candidate.id, founder_id=ident).on_conflict_do_nothing())
    db.commit()


@router.delete("/{ident}/save", status_code=204)
def unsave_founder(ident: str, db: Db, candidate: Workspace):
    row = db.get(Founder, ident)
    if not row or row.is_demo != candidate.is_demo:
        raise HTTPException(404, "Founder was not found in this workspace")
    saved = db.get(SavedFounder, (candidate.id, ident))
    if saved:
        db.delete(saved)
        db.commit()
