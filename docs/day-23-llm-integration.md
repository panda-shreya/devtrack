# Day 23 — Connect an LLM API (`POST /api/v1/ai/analyze`)

## Overview

Day 23 integrates real server-side LLM inference into `services/ai` (`devtrack-ai`) using `httpx.AsyncClient` with structured JSON output enforcement, strict Pydantic schema validation, bounded exponential retries, explicit failure codes, and correlation/token telemetry.

## Key Changes

- **`services/ai/app/config.py`, `pyproject.toml`, `requirements.txt`**: Promoted `httpx>=0.28.0` to runtime dependencies and added `LLM_MAX_RETRIES` + `LLM_BASE_URL` settings alongside `LLM_PROVIDER` (`gemini` | `openai`), `LLM_API_KEY`, `LLM_MODEL`, and `REQUEST_TIMEOUT_SECONDS`.
- **`services/ai/app/schemas/analyze.py`**: Defined `AnalyzeIssueRequest`, `AnalyzedIssueDraft` (strict DevTrack `type`, `category`, `severity`, `priority`, `reproductionSteps`, `expectedBehavior`, `actualBehavior`, `reasoning`, `confidence`), `AITelemetry`, and `AnalyzeIssueResponse`.
- **`services/ai/app/services/llm_client.py`**: Built `HttpLLMClient` supporting Google Gemini (`generateContent` with header auth `x-goog-api-key` + JSON MIME mode) and OpenAI-compatible (`/chat/completions` JSON mode), bounded retries on transient HTTP `429`/`5xx`/timeouts, explicit `503 AI_PROVIDER_NOT_CONFIGURED` / `504 AI_PROVIDER_TIMEOUT` / `502 AI_INVALID_STRUCTURED_OUTPUT` error mapping, and markdown code-fence stripping.
- **`services/ai/app/services/issue_analyzer.py` & `app/routes/analyze.py`**: Prompt-hardened `<bug_report>` boundary framing (`IssueAnalyzerService`), Pydantic validation, latency/token telemetry logging, and `POST /api/v1/ai/analyze` guarded by `X-AI-Service-Secret`.
- **`services/ai/tests/test_analyze.py`**: Added 7 `pytest` cases using `httpx.MockTransport` covering internal-secret protection (`401`), Gemini telemetry, OpenAI transient `503` retry recovery + code-fence cleanup, missing API key (`503`), schema validation failure (`502`), timeout retries (`504`), and short input validation (`422`).
