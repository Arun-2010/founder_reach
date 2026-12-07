from collections.abc import Iterator

from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from .config import settings


class Base(DeclarativeBase):
    pass


def make_engine(url: str):
    database = create_engine(url, connect_args={"check_same_thread": False, "timeout": 10})
    event.listen(database, "connect", enable_foreign_keys)
    return database


def enable_foreign_keys(connection, _record):
    connection.execute("PRAGMA foreign_keys=ON")


engine = make_engine(settings.database_url)
SessionLocal = sessionmaker(engine, expire_on_commit=False)


def get_db() -> Iterator[Session]:
    with SessionLocal() as session:
        yield session
