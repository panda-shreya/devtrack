from functools import lru_cache
import os
from pathlib import Path
from typing import Literal
from dotenv import load_dotenv
from pydantic import BaseModel, Field, model_validator

# Load monorepo root .env in local development without overriding explicit env vars
_RESOLVED_PARENTS = Path(__file__).resolve().parents
_ROOT_ENV = (_RESOLVED_PARENTS[3] / ".env") if len(_RESOLVED_PARENTS) > 3 else None
if _ROOT_ENV and _ROOT_ENV.exists():
    load_dotenv(_ROOT_ENV, override=False)

_DEV_FALLBACK_AI_SECRET = "devtrack_local_only_ai_service_secret_minimum_32"


class Settings(BaseModel):
    """Runtime configuration for the DevTrack FastAPI AI microservice."""

    environment: Literal["development", "test", "production"] = "development"
    ai_port: int = Field(default=8000, ge=1, le=65535)
    log_level: Literal["DEBUG", "INFO", "WARNING", "ERROR"] = "INFO"

    ai_service_secret: str = Field(default=_DEV_FALLBACK_AI_SECRET, min_length=16)
    llm_provider: Literal["gemini", "openai"] = "gemini"
    llm_api_key: str | None = None
    llm_base_url: str | None = None
    llm_model: str = Field(default="gemini-3.5-flash-lite", min_length=1)
    llm_max_retries: int = Field(default=2, ge=0, le=5)
    embedding_model: str = Field(default="gemini-embedding-001", min_length=1)
    embedding_dimensions: int = Field(default=768, ge=64, le=4096)
    request_timeout_seconds: int = Field(default=30, ge=5, le=120)
    database_url: str | None = None

    @model_validator(mode="after")
    def validate_production_secrets(self) -> "Settings":
        if self.environment == "production":
            if self.ai_service_secret == _DEV_FALLBACK_AI_SECRET:
                raise ValueError("AI_SERVICE_SECRET must be configured in production")
            if not self.llm_api_key or self.llm_api_key.startswith("replace_with_"):
                raise ValueError("LLM_API_KEY must be configured in production")
        return self

    @property
    def llm_configured(self) -> bool:
        return bool(self.llm_api_key and not self.llm_api_key.startswith("replace_with_"))


def load_settings_from_env() -> Settings:
    env_name = os.getenv("ENVIRONMENT", os.getenv("NODE_ENV", "development")).lower()
    if env_name not in {"development", "test", "production"}:
        env_name = "development"

    default_log = "WARNING" if env_name == "test" else "INFO"
    provider = os.getenv("LLM_PROVIDER", "gemini").strip().lower()
    if provider not in {"gemini", "openai"}:
        provider = "gemini"

    return Settings(
        environment=env_name,  # type: ignore[arg-type]
        ai_port=int(os.getenv("AI_PORT", os.getenv("PORT", "8000"))),
        log_level=os.getenv("AI_LOG_LEVEL", default_log).upper(),  # type: ignore[arg-type]
        ai_service_secret=os.getenv("AI_SERVICE_SECRET") or _DEV_FALLBACK_AI_SECRET,
        llm_provider=provider,  # type: ignore[arg-type]
        llm_api_key=os.getenv("LLM_API_KEY") or None,
        llm_base_url=os.getenv("LLM_BASE_URL") or None,
        llm_model=os.getenv("LLM_MODEL", "gemini-3.5-flash-lite"),
        llm_max_retries=int(os.getenv("LLM_MAX_RETRIES", "2")),
        embedding_model=os.getenv("EMBEDDING_MODEL", "gemini-embedding-001"),
        embedding_dimensions=int(os.getenv("EMBEDDING_DIMENSIONS", "768")),
        request_timeout_seconds=int(os.getenv("REQUEST_TIMEOUT_SECONDS", "30")),
        database_url=os.getenv("DATABASE_URL") or None,
    )


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return load_settings_from_env()
