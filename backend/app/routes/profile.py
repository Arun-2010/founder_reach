from uuid import uuid4

from fastapi import APIRouter, File, HTTPException, UploadFile
from sqlalchemy import select

from ..models import Video
from ..schemas import ParsedResume, Profile, ResumeText, VideoInput, VideoView
from ..services.parser import MAX_BYTES, extract_pdf, parse_text
from .dependencies import Db, Workspace, begin_write, get_video, video_view

router = APIRouter()


@router.get("/profile", response_model=Profile)
def profile(candidate: Workspace):
    return candidate.profile


@router.put("/profile", response_model=Profile)
def save_profile(payload: Profile, db: Db, candidate: Workspace):
    if not payload.name:
        raise HTTPException(422, "Enter your name before confirming the profile")
    begin_write(db)
    candidate.profile = payload.model_dump()
    ids = {project.id for project in payload.projects}
    for video in db.scalars(select(Video).where(Video.candidate_id == candidate.id)):
        if video.data.get("project_id") and video.data["project_id"] not in ids:
            video.data = {**video.data, "project_id": None}
    db.commit()
    return payload


@router.post("/profile/parse", response_model=ParsedResume)
def parse_resume(_candidate: Workspace, file: UploadFile = File(...)):
    try:
        text = extract_pdf(file.filename or "", file.content_type, file.file.read(MAX_BYTES + 1))
    except ValueError as error:
        raise HTTPException(422, str(error)) from error
    finally:
        file.file.close()
    return parse_text(text)


@router.post("/profile/parse-text", response_model=ParsedResume)
def parse_resume_text(payload: ResumeText, _candidate: Workspace):
    return parse_text(payload.text)


@router.get("/videos", response_model=list[VideoView])
def list_videos(db: Db, candidate: Workspace):
    return [video_view(video) for video in db.scalars(select(Video).where(Video.candidate_id == candidate.id)
                                                       .order_by(Video.created_at.desc()))]


def validate_project(payload: VideoInput, candidate):
    if payload.project_id and payload.project_id not in {project["id"] for project in candidate.profile.get("projects", [])}:
        raise HTTPException(422, "Choose a project from this profile")


@router.post("/videos", response_model=VideoView, status_code=201)
def add_video(payload: VideoInput, db: Db, candidate: Workspace):
    begin_write(db)
    validate_project(payload, candidate)
    item = Video(id=uuid4().hex, candidate_id=candidate.id, data=payload.model_dump())
    db.add(item)
    db.commit()
    return video_view(item)


@router.patch("/videos/{ident}", response_model=VideoView)
def edit_video(ident: str, payload: VideoInput, db: Db, candidate: Workspace):
    begin_write(db)
    validate_project(payload, candidate)
    item = get_video(db, candidate, ident)
    item.data = payload.model_dump()
    db.commit()
    return video_view(item)


@router.delete("/videos/{ident}", status_code=204)
def delete_video(ident: str, db: Db, candidate: Workspace):
    begin_write(db)
    db.delete(get_video(db, candidate, ident))
    db.commit()
