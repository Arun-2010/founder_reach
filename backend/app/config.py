import os
from pathlib import Path
from typing import Literal
from urllib.parse import urlsplit

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT = Path(__file__).resolve().parents[1]

# The graph runs locally even if tracing was enabled in a parent shell.
os.environ["LANGSMITH_TRACING"] = "false"
os.environ["LANGCHAIN_TRACING_V2"] = "false"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=ROOT / ".env", extra="ignore")

    database_url: str = f"sqlite:///{(ROOT / 'founderreach.sqlite3').as_posix()}"
    llm_provider: Literal["ollama"] = "ollama"
    llm_enabled: bool = True
    ollama_base_url: str = "http://127.0.0.1:11434"
    ollama_model: str = "qwen2.5:1.5b"
    ollama_timeout_seconds: float = Field(90, gt=0, le=180)
    ollama_num_ctx: int = Field(4096, ge=1024, le=16384)
    mail_mode: Literal["disabled", "mailpit", "self-test SMTP"] = "disabled"
    smtp_host: str = "localhost"
    smtp_port: int = Field(1025, ge=1, le=65535)
    smtp_from: str = "founderreach@example.test"
    smtp_username: str = ""
    smtp_password: str = ""
    test_email_to: str = "demo@example.test"
    cors_origins: list[str] = ["http://localhost:5173", "http://127.0.0.1:5173"]

    @field_validator("ollama_base_url")
    @classmethod
    def loopback_only(cls, value: str) -> str:
        url = urlsplit(value)
        if (url.scheme not in {"http", "https"} or url.hostname not in {"localhost", "127.0.0.1", "::1"}
                or url.username or url.password or url.path not in {"", "/"} or url.query or url.fragment):
            raise ValueError("Ollama must use a local loopback HTTP origin")
        return value.rstrip("/")


settings = Settings()
