# Day 22 — Python & FastAPI Fundamentals (AI Microservice)

## Overview

Day 22 sets up the independent Python **FastAPI** AI microservice in `services/ai/` (`devtrack-ai`) with Pydantic runtime configuration, structured JSON logging with `X-Request-Id` correlation, centralized error envelopes, internal service-to-service authentication (`X-AI-Service-Secret`), and automated `pytest` tests.

## Architecture Role

```
Next.js Frontend ─▶ Express API (apps/api) ─▶ FastAPI AI Service (services/ai) ─▶ LLM Provider
```

Separating `services/ai` from Node/Express isolates CPU-heavy tokenization/embeddings, uses Python's typed Pydantic + FastAPI ecosystem cleanly, and prevents client-side API key exposure or authorization bypasses.

## Key Files

- **`services/ai/app/config.py`**: Loads root `.env` safely via `python-dotenv`, validates runtime settings (`AI_PORT`, `LLM_PROVIDER`, `LLM_MODEL`, `EMBEDDING_MODEL`, `REQUEST_TIMEOUT_SECONDS`), and enforces non-fallback secrets when `ENVIRONMENT=production`.
- **`services/ai/app/dependencies.py`**: `verify_internal_service_secret` validates `X-AI-Service-Secret` using `hmac.compare_digest` before allowing access to private `/api/v1/ai/*` routes.
- **`services/ai/app/schemas/common.py`**: Shared `ApiSuccessEnvelope`, `ApiErrorEnvelope`, and `HealthPayload` models aligned with DevTrack API conventions.
- **`services/ai/app/utils/logging.py` & `exceptions.py`**: Single-line JSON structured logger and global FastAPI handlers (`AIServiceError`, `RequestValidationError`, `HTTPException`, unhandled `500`) echoing `X-Request-Id`.
- **`services/ai/app/routes/health.py` & `main.py`**: Exposes `GET /health`, `GET /api/v1/health`, and protected `GET /api/v1/ai/status` via `create_app()`.
- **`services/ai/tests/test_health.py` & `test_security.py`**: Pytest coverage for health checks, correlation headers, response envelopes, and `401` / `200` internal secret enforcement.
- **`services/ai/requirements.txt`, `pyproject.toml`, `Dockerfile`**: Local venv and container build definitions.

## Running Locally

```bash
cd services/ai
python -m venv .venv
.venv\Scripts\python -m pip install -e ".[dev]"
.venv\Scripts\python -m pytest -v
.venv\Scripts\python -m uvicorn app.main:app --host 0.0.0.0 --port 8000
```
