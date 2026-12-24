from fastapi.testclient import TestClient
from app.config import Settings, get_settings
from app.main import app
from app.routes.analyze import get_llm_client
from app.services.llm_client import LLMCompletionResult


def _settings(*, configured: bool = False) -> Settings:
    return Settings(
        environment="test",
        ai_service_secret="test-internal-secret-123456",
        llm_provider="gemini",
        llm_api_key="test-key-999" if configured else None,
        llm_model="gemini-2.5-flash",
        llm_max_retries=1,
        request_timeout_seconds=10,
    )


def _headers(secret: str = "test-internal-secret-123456") -> dict[str, str]:
    return {
        "X-AI-Service-Secret": secret,
        "X-Request-Id": "req-summarize-test-1",
    }


def _sample_payload(*, mode: str = "auto") -> dict[str, object]:
    return {
        "issueKey": "DEV-104",
        "title": "Profile image uploads fail above 5 MB",
        "description": "Uploads succeed for small PNGs but return 500 on larger payloads.",
        "status": "IN_PROGRESS",
        "priority": "HIGH",
        "comments": [
            {
                "authorName": "Shreya",
                "body": "Reproduced locally: nginx client_max_body_size is 10m, so the Express stream parser is failing first.",
                "createdAt": "2026-12-20T10:00:00Z",
            },
            {
                "authorName": "Rahul",
                "body": "Agreed, let's switch to streaming multipart uploads directly to S3 pre-signed URLs. Should we keep a 15 MB cap?",
                "createdAt": "2026-12-20T10:05:00Z",
            },
        ],
        "mode": mode,
    }


def test_summarize_requires_internal_secret() -> None:
    app.dependency_overrides.clear()
    client = TestClient(app)
    res = client.post("/api/v1/ai/summarize", json=_sample_payload())
    assert res.status_code == 401


def test_summarize_heuristic_fallback_extracts_decisions_findings_and_questions() -> None:
    app.dependency_overrides[get_settings] = lambda: _settings(configured=False)
    try:
        client = TestClient(app)
        res = client.post(
            "/api/v1/ai/summarize",
            headers=_headers(),
            json=_sample_payload(mode="auto"),
        )
        assert res.status_code == 200
        data = res.json()["data"]
        assert data["method"] == "heuristic"
        assert data["commentCount"] == 2
        summary = data["summary"]
        assert "DEV-104" in summary["mainProblem"]
        assert len(summary["importantFindings"]) >= 1
        assert any("S3" in item or "Agreed" in item for item in summary["decisions"])
        assert any("?" in item for item in summary["outstandingQuestions"])
        assert len(summary["suggestedNextActions"]) >= 1
    finally:
        app.dependency_overrides.clear()


def test_summarize_llm_mode_validates_structured_output_and_errors() -> None:
    class _StubLLM:
        def __init__(self, payload: dict[str, object]) -> None:
            self._payload = payload

        async def generate_structured_json(
            self, *, system_prompt: str, user_prompt: str
        ) -> LLMCompletionResult:
            assert "DEV-104" in user_prompt
            return LLMCompletionResult(
                parsed_json=self._payload,
                provider="gemini",
                model="gemini-2.5-flash",
                prompt_tokens=160,
                completion_tokens=72,
                total_tokens=232,
                attempts=1,
            )

    app.dependency_overrides[get_settings] = lambda: _settings(configured=True)
    app.dependency_overrides[get_llm_client] = lambda: _StubLLM(
        {
            "mainProblem": "Large profile image uploads above 5 MB crash inside Express request buffering.",
            "importantFindings": ["Express multipart buffer hits memory/payload limits before Nginx."],
            "decisions": ["Adopted pre-signed S3 upload URLs instead of proxy buffering."],
            "outstandingQuestions": ["Confirm whether the maximum upload threshold should be 15 MB."],
            "suggestedNextActions": [
                "Implement pre-signed upload endpoint in attachments module.",
                "Add integration tests for 15 MB boundary validation.",
            ],
        }
    )
    try:
        client = TestClient(app)
        res = client.post(
            "/api/v1/ai/summarize",
            headers=_headers(),
            json=_sample_payload(mode="llm"),
        )
        assert res.status_code == 200
        body = res.json()["data"]
        assert body["method"] == "llm"
        assert body["telemetry"]["totalTokens"] == 232
        assert len(body["summary"]["suggestedNextActions"]) == 2
    finally:
        app.dependency_overrides.clear()

    # Invalid LLM schema fails cleanly 502
    app.dependency_overrides[get_settings] = lambda: _settings(configured=True)
    app.dependency_overrides[get_llm_client] = lambda: _StubLLM({"mainProblem": "x"})
    try:
        client = TestClient(app)
        bad_res = client.post(
            "/api/v1/ai/summarize",
            headers=_headers(),
            json=_sample_payload(mode="llm"),
        )
        assert bad_res.status_code == 502
        assert bad_res.json()["error"]["code"] == "AI_INVALID_STRUCTURED_OUTPUT"
    finally:
        app.dependency_overrides.clear()

    # Unconfigured llm mode fails cleanly 503
    app.dependency_overrides[get_settings] = lambda: _settings(configured=False)
    try:
        client = TestClient(app)
        res_503 = client.post(
            "/api/v1/ai/summarize",
            headers=_headers(),
            json=_sample_payload(mode="llm"),
        )
        assert res_503.status_code == 503
    finally:
        app.dependency_overrides.clear()
