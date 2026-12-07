from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import func, select, text

from .config import settings
from .models import Founder, Outreach, SavedFounder, Video
from .routes import founders, outreach, profile
from .routes.dependencies import Db, Workspace, begin_write, ranked, reset_workspace
from .seed import DEMO_PROFILE, initialize
from .services.ollama_client import ollama
from .services.smtp import configuration


@asynccontextmanager
async def lifespan(_app):
    initialize()
    yield


app = FastAPI(title="FounderReach", version="0.1.0", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origins, allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
                   allow_headers=["Content-Type", "X-Workspace"])
for router in (profile.router, founders.router, outreach.router):
    app.include_router(router, prefix="/api")


@app.middleware("http")
async def local_write_header(request: Request, call_next):
    if (request.url.path.startswith("/api/") and request.method in {"POST", "PUT", "PATCH", "DELETE"}
            and request.headers.get("x-workspace") not in {"local", "demo"}):
        from fastapi.responses import JSONResponse
        return JSONResponse({"detail": "Supply X-Workspace: local or demo."}, status_code=400)
    return await call_next(request)


@app.get("/api/health")
def health(db: Db):
    db.execute(text("SELECT 1"))
    return {"status": "ok", "database": "ready"}


@app.get("/api/settings")
def workspace_settings(db: Db, candidate: Workspace):
    count = db.scalar(select(func.count()).select_from(Founder).where(Founder.is_demo == candidate.is_demo))
    config = configuration()
    return {"workspace": candidate.id, "founders": count, "data_source": "Fictional demo fixture" if candidate.is_demo else "Curated CSV import",
            "mail_mode": settings.mail_mode, "mail_ready": config is not None, "test_recipient": config.recipient if config else None,
            "ollama_status": ollama.readiness(), "ollama_model": settings.ollama_model}


@app.get("/api/dashboard")
def dashboard(db: Db, candidate: Workspace):
    matches = ranked(db, candidate)
    items = db.scalars(select(Outreach).where(Outreach.candidate_id == candidate.id)
                       .order_by(Outreach.updated_at.desc()).limit(5)).all()
    def count_records(model, *filters):
        return db.scalar(select(func.count()).select_from(model).where(model.candidate_id == candidate.id, *filters))
    return {
        "matched": sum(row.match.score is not None and row.match.score > 0 for row in matches),
        "saved": count_records(SavedFounder),
        "drafts": count_records(Outreach, Outreach.status == "draft"),
        "test_sent": count_records(Outreach, Outreach.sent_at.is_not(None)),
        "videos": count_records(Video), "profile_complete": bool(candidate.profile.get("name")),
        "name": candidate.profile.get("name") or "",
        "recent": [{"id": item.id, "founder": item.founder.facts["name"], "startup": item.founder.startup.facts["name"],
                    "status": item.status, "at": item.updated_at} for item in items],
    }


@app.post("/api/settings/reset-demo", status_code=204)
def reset_demo(db: Db, candidate: Workspace):
    if not candidate.is_demo:
        raise HTTPException(409, "Only the demo workspace can be reset")
    begin_write(db)
    active = db.scalar(select(func.count()).select_from(Outreach).join(outreach.SendAttempt)
                       .where(Outreach.candidate_id == candidate.id, outreach.SendAttempt.outcome == "pending"))
    if active:
        raise HTTPException(409, "Wait for the in-progress test send before resetting the demo")
    reset_workspace(db, candidate)
    candidate.profile = DEMO_PROFILE.model_dump()
    db.commit()


dist = Path(__file__).resolve().parents[2] / "frontend" / "dist"
if (dist / "assets").is_dir():
    app.mount("/assets", StaticFiles(directory=dist / "assets"), name="assets")


@app.get("/{path:path}", include_in_schema=False)
def frontend(path: str):
    if path == "api" or path.startswith("api/") or not (dist / "index.html").is_file():
        raise HTTPException(404, "Route not found")
    return FileResponse(dist / "index.html")
