import json
from fastapi.testclient import TestClient
import httpx
from app.config import Settings, get_settings
from app.main import app
from app.routes.analyze import get_llm_client
from app.services.llm_client import HttpLLMClient


def _test_settings(
    *,
    provider: str = "gemini",
    api_key: str | None = "test-llm-key-12345",
    max_retries: int = 2,
) -> Settings:
    return Settings(
        environment="test",
        ai_service_secret="test-internal-secret-123456",
        llm_provider=provider,  # type: ignore[arg-type]
        llm_api_key=api_key,
        llm_model="gemini-2.5-flash" if provider == "gemini" else "gpt-4o-mini",
        llm_max_retries=max_retries,
        request_timeout_seconds=10,
    )


def _headers(secret: str = "test-internal-secret-123456") -> dict[str, str]:
    return {
        "X-AI-Service-Secret": secret,
        "X-Request-Id": "req-analyze-test-1",
    }


def _valid_llm_json() -> dict[str, object]:
    return {
        "title": "Profile picture upload fails on large images",
        "description": "Uploads succeed for small images but fail intermittently for larger files due to payload limit/timeouts.",
        "type": "BUG",
        "category": "BACKEND",
        "severity": "HIGH",
        "priority": "HIGH",
        "reproductionSteps": [
            "Open profile settings",
            "Select a PNG image larger than 8 MB",
            "Click Upload and observe crash",
        ],
        "expectedBehavior": "File either uploads cleanly or returns a clear 413 validation error.",
        "actualBehavior": "Request crashes intermittently for large files.",
        "reasoning": "Intermittent failure on large payloads indicates missing streaming/upload limit handling.",
        "confidence": 0.92,
    }


def test_analyze_requires_internal_secret() -> None:
    app.dependency_overrides.clear()
    client = TestClient(app)
    res = client.post(
        "/api/v1/ai/analyze",
        json={"description": "The app crashes when uploading large profile pictures."},
    )
    assert res.status_code == 401
    assert res.json()["error"]["code"] == "UNAUTHORIZED_INTERNAL_SERVICE"


def test_analyze_gemini_success_with_telemetry() -> None:
    settings = _test_settings(provider="gemini")
    captured_headers: dict[str, str] = {}

    def handler(request: httpx.Request) -> httpx.Response:
        captured_headers.update(dict(request.headers))
        return httpx.Response(
            200,
            json={
                "candidates": [
                    {"content": {"parts": [{"text": json.dumps(_valid_llm_json())}]}}
                ],
                "usageMetadata": {
                    "promptTokenCount": 140,
                    "candidatesTokenCount": 95,
                    "totalTokenCount": 235,
                },
            },
        )

    transport = httpx.MockTransport(handler)
    app.dependency_overrides[get_settings] = lambda: settings
    app.dependency_overrides[get_llm_client] = lambda: HttpLLMClient(
        settings, transport=transport, retry_base_delay_seconds=0.01
    )

    try:
        client = TestClient(app)
        res = client.post(
            "/api/v1/ai/analyze",
            headers=_headers(),
            json={
                "projectName": "DevTrack Core",
                "description": "The application crashes when I try to upload a large profile picture.",
            },
        )
        assert res.status_code == 200
        assert captured_headers.get("x-goog-api-key") == "test-llm-key-12345"

        body = res.json()
        assert body["success"] is True
        assert body["meta"]["requestId"] == "req-analyze-test-1"
        draft = body["data"]["draft"]
        assert draft["type"] == "BUG"
        assert draft["category"] == "BACKEND"
        assert draft["severity"] == "HIGH"
        assert len(draft["reproductionSteps"]) == 3

        telemetry = body["data"]["telemetry"]
        assert telemetry["provider"] == "gemini"
        assert telemetry["model"] == "gemini-2.5-flash"
        assert telemetry["totalTokens"] == 235
        assert telemetry["attempts"] == 1
    finally:
        app.dependency_overrides.clear()


def test_analyze_openai_retries_transient_503_and_strips_markdown_fences() -> None:
    settings = _test_settings(provider="openai", max_retries=2)
    call_count = 0

    def handler(_request: httpx.Request) -> httpx.Response:
        nonlocal call_count
        call_count += 1
        if call_count == 1:
            return httpx.Response(503, json={"error": {"message": "temporary overload"}})
        fenced = f"```json\n{json.dumps(_valid_llm_json())}\n```"
        return httpx.Response(
            200,
            json={
                "choices": [{"message": {"content": fenced}}],
                "usage": {"prompt_tokens": 110, "completion_tokens": 80, "total_tokens": 190},
            },
        )

    transport = httpx.MockTransport(handler)
    app.dependency_overrides[get_settings] = lambda: settings
    app.dependency_overrides[get_llm_client] = lambda: HttpLLMClient(
        settings, transport=transport, retry_base_delay_seconds=0.01
    )

    try:
        client = TestClient(app)
        res = client.post(
            "/api/v1/ai/analyze",
            headers=_headers(),
            json={"description": "Large avatar upload fails intermittently on production."},
        )
        assert res.status_code == 200
        body = res.json()
        assert body["data"]["telemetry"]["attempts"] == 2
        assert body["data"]["telemetry"]["totalTokens"] == 190
        assert call_count == 2
    finally:
        app.dependency_overrides.clear()


def test_analyze_returns_503_when_api_key_missing() -> None:
    settings = _test_settings(api_key=None)
    app.dependency_overrides[get_settings] = lambda: settings
    app.dependency_overrides[get_llm_client] = lambda: HttpLLMClient(settings)

    try:
        client = TestClient(app)
        res = client.post(
            "/api/v1/ai/analyze",
            headers=_headers(),
            json={"description": "Application throws 500 error during password reset."},
        )
        assert res.status_code == 503
        assert res.json()["error"]["code"] == "AI_PROVIDER_NOT_CONFIGURED"
    finally:
        app.dependency_overrides.clear()


def test_analyze_returns_502_on_invalid_model_schema() -> None:
    settings = _test_settings(provider="gemini")
    bad_payload = _valid_llm_json()
    bad_payload["category"] = "NOT_A_VALID_CATEGORY"

    def handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            json={"candidates": [{"content": {"parts": [{"text": json.dumps(bad_payload)}]}}]},
        )

    app.dependency_overrides[get_settings] = lambda: settings
    app.dependency_overrides[get_llm_client] = lambda: HttpLLMClient(
        settings, transport=httpx.MockTransport(handler), retry_base_delay_seconds=0.01
    )

    try:
        client = TestClient(app)
        res = client.post(
            "/api/v1/ai/analyze",
            headers=_headers(),
            json={"description": "Auth cookies fail to persist in Safari WebKit browsers."},
        )
        assert res.status_code == 502
        assert res.json()["error"]["code"] == "AI_INVALID_STRUCTURED_OUTPUT"
    finally:
        app.dependency_overrides.clear()


def test_analyze_returns_504_after_timeout_retries() -> None:
    settings = _test_settings(provider="gemini", max_retries=1)
    attempts = 0

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal attempts
        attempts += 1
        raise httpx.ReadTimeout("upstream timed out", request=request)

    app.dependency_overrides[get_settings] = lambda: settings
    app.dependency_overrides[get_llm_client] = lambda: HttpLLMClient(
        settings, transport=httpx.MockTransport(handler), retry_base_delay_seconds=0.01
    )

    try:
        client = TestClient(app)
        res = client.post(
            "/api/v1/ai/analyze",
            headers=_headers(),
            json={"description": "Worker stalls indefinitely on large CSV exports."},
        )
        assert res.status_code == 504
        assert res.json()["error"]["code"] == "AI_PROVIDER_TIMEOUT"
        assert attempts == 2
    finally:
        app.dependency_overrides.clear()


def test_analyze_rejects_too_short_input() -> None:
    settings = _test_settings()
    app.dependency_overrides[get_settings] = lambda: settings

    try:
        client = TestClient(app)
        res = client.post(
            "/api/v1/ai/analyze",
            headers=_headers(),
            json={"description": "bug"},
        )
        assert res.status_code == 422
        assert res.json()["error"]["code"] == "VALIDATION_ERROR"
    finally:
        app.dependency_overrides.clear()
