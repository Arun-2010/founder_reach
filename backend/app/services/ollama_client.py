import json
from threading import Lock
from typing import TypeVar

import httpx
from pydantic import BaseModel, ValidationError

from ..config import settings

Schema = TypeVar("Schema", bound=BaseModel)


class ModelUnavailable(Exception):
    pass


class OllamaClient:
    def __init__(self):
        self._lock = Lock()

    def readiness(self):
        if not settings.llm_enabled:
            return "disabled"
        try:
            with httpx.Client(timeout=1.25, trust_env=False) as client:
                response = client.get(settings.ollama_base_url + "/api/tags")
                response.raise_for_status()
                models = response.json()["models"]
                if any(model.get("name") == settings.ollama_model for model in models):
                    return "ready"
                return "model_missing"
        except (httpx.HTTPError, ValueError, KeyError, TypeError, AttributeError):
            return "offline"

    def structured(
        self, schema: type[Schema], instruction: str, data: dict, tokens: int = 500,
        *, format_schema: dict | None = None,
    ) -> Schema:
        if not settings.llm_enabled:
            raise ModelUnavailable("Local AI is disabled")
        if not self._lock.acquire(timeout=2):
            raise ModelUnavailable("Local AI is busy")
        try:
            with httpx.Client(timeout=settings.ollama_timeout_seconds, trust_env=False) as client:
                response = client.post(settings.ollama_base_url + "/api/chat", json={
                    "model": settings.ollama_model,
                    "stream": False,
                    "format": format_schema if format_schema is not None else schema.model_json_schema(),
                    "messages": [{"role": "system", "content": instruction},
                                 {"role": "user", "content": json.dumps(data, ensure_ascii=False)}],
                    "options": {"temperature": 0.15, "num_ctx": settings.ollama_num_ctx, "num_predict": tokens},
                })
                if response.status_code == 404:
                    raise ModelUnavailable("Local model is missing")
                response.raise_for_status()
                return schema.model_validate_json(response.json()["message"]["content"])
        except (httpx.HTTPError, ValidationError, ValueError, KeyError, TypeError) as error:
            raise ModelUnavailable("Local AI was unavailable or returned invalid structured output") from error
        finally:
            self._lock.release()


ollama = OllamaClient()
