"""Isolated backend and loopback-only SMTP capture for browser tests."""
import os
from pathlib import Path
from tempfile import TemporaryDirectory

import uvicorn
from aiosmtpd.controller import Controller


class Capture:
    async def handle_DATA(self, server, session, envelope):
        if envelope.rcpt_tos != ["browser-capture@example.test"]:
            return "550 The browser test must use the configured capture inbox"
        if b"Subject: [TEST]" not in envelope.content:
            return "550 A test subject prefix is required"
        return "250 Captured locally"


if __name__ == "__main__":
    with TemporaryDirectory(prefix="founderreach-e2e-") as directory:
        os.environ.update({
            "DATABASE_URL": f"sqlite:///{(Path(directory) / 'e2e.sqlite3').as_posix()}",
            "LLM_ENABLED": "false",
            "MAIL_MODE": "mailpit",
            "SMTP_HOST": "127.0.0.1",
            "SMTP_PORT": "8926",
            "SMTP_FROM": "founderreach@example.test",
            "TEST_EMAIL_TO": "browser-capture@example.test",
        })
        capture = Controller(Capture(), hostname="127.0.0.1", port=8926)
        capture.start()
        try:
            uvicorn.run("app.main:app", host="127.0.0.1", port=8910)
        finally:
            from app.database import engine
            engine.dispose()
            capture.stop()
