import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import sessionmaker

from app import database, seed
from app.config import settings
from app.main import app


@pytest.fixture
def client(tmp_path, monkeypatch):
    test_engine = database.make_engine(f"sqlite:///{(tmp_path / 'test.sqlite3').as_posix()}")
    factory = sessionmaker(test_engine, expire_on_commit=False)
    monkeypatch.setattr(seed, "engine", test_engine)
    monkeypatch.setattr(seed, "SessionLocal", factory)
    monkeypatch.setattr(database, "SessionLocal", factory)
    monkeypatch.setattr(settings, "llm_enabled", False)
    monkeypatch.setattr(settings, "mail_mode", "disabled")
    with TestClient(app, headers={"X-Workspace": "demo"}) as test_client:
        yield test_client
    test_engine.dispose()
