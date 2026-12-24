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
        "X-Request-Id": "req-assistant-test-1",
    }


def _snapshot() -> dict[str, object]:
    return {
        "scopeLabel": "DEV — Platform Core",
        "generatedAt": "2026-12-20T10:30:00Z",
        "totalIssues": 8,
        "openIssues": 5,
        "completedIssues": 3,
        "overdueIssuesCount": 2,
        "statusCounts": {
            "BACKLOG": 1,
            "TODO": 1,
            "IN_PROGRESS": 2,
            "IN_REVIEW": 1,
            "DONE": 3,
        },
        "urgentIssues": [
            {
                "key": "DEV-101",
                "title": "JWT refresh token rotation 500 error",
                "status": "IN_PROGRESS",
                "priority": "URGENT",
                "severity": "CRITICAL",
                "assigneeName": "Ananya",
                "dueDate": "2026-12-18",
                "daysOverdue": 2,
            }
        ],
        "overdueIssues": [
            {
                "key": "DEV-101",
                "title": "JWT refresh token rotation 500 error",
                "status": "IN_PROGRESS",
                "priority": "URGENT",
                "severity": "CRITICAL",
                "assigneeName": "Ananya",
                "dueDate": "2026-12-18",
                "daysOverdue": 2,
            },
            {
                "key": "DEV-105",
                "title": "Pgvector HNSW index migration script",
                "status": "TODO",
                "priority": "HIGH",
                "severity": "MEDIUM",
                "assigneeName": "Rahul",
                "dueDate": "2026-12-19",
                "daysOverdue": 1,
            },
        ],
        "workloadByDeveloper": [
            {
                "developerName": "Ananya",
                "openIssues": 4,
                "urgentIssues": 1,
                "overdueIssues": 1,
            },
            {
                "developerName": "Rahul",
                "openIssues": 1,
                "urgentIssues": 0,
                "overdueIssues": 1,
            },
        ],
        "projects": [
            {
                "key": "DEV",
                "name": "Platform Core",
                "status": "ACTIVE",
                "deadline": "2026-12-28",
                "totalIssues": 8,
                "openIssues": 5,
                "overdueIssues": 2,
            }
        ],
    }


def test_assistant_requires_internal_secret() -> None:
    app.dependency_overrides.clear()
    client = TestClient(app)
    res = client.post(
        "/api/v1/ai/assistant",
        json={"question": "Which tasks are overdue?", "context": _snapshot()},
    )
    assert res.status_code == 401


def test_assistant_heuristic_answers_workload_overdue_and_status_from_real_facts() -> None:
    app.dependency_overrides[get_settings] = lambda: _settings(configured=False)
    try:
        client = TestClient(app)

        workload_res = client.post(
            "/api/v1/ai/assistant",
            headers=_headers(),
            json={
                "question": "Which developers have the highest workload?",
                "context": _snapshot(),
                "mode": "auto",
            },
        )
        assert workload_res.status_code == 200
        workload = workload_res.json()["data"]["response"]
        assert "Ananya" in workload["answer"]
        assert "4 open" in workload["answer"]
        assert len(workload["recommendations"]) >= 1

        overdue_res = client.post(
            "/api/v1/ai/assistant",
            headers=_headers(),
            json={
                "question": "Which tasks are overdue?",
                "context": _snapshot(),
                "mode": "auto",
            },
        )
        assert overdue_res.status_code == 200
        overdue = overdue_res.json()["data"]["response"]
        assert "DEV-101" in overdue["referencedIssues"]
        assert "DEV-105" in overdue["referencedIssues"]
        assert "2 overdue issue" in overdue["answer"]

        summary_res = client.post(
            "/api/v1/ai/assistant",
            headers=_headers(),
            json={
                "question": "Summarize this project's current status.",
                "context": _snapshot(),
                "mode": "auto",
            },
        )
        assert summary_res.status_code == 200
        assert "38% complete" in summary_res.json()["data"]["response"]["answer"]
    finally:
        app.dependency_overrides.clear()


def test_assistant_llm_strips_unverified_issue_keys_and_enforces_schema() -> None:
    class _StubLLM:
        def __init__(self, payload: dict[str, object]) -> None:
            self._payload = payload

        async def generate_structured_json(
            self, *, system_prompt: str, user_prompt: str
        ) -> LLMCompletionResult:
            return LLMCompletionResult(
                parsed_json=self._payload,
                provider="gemini",
                model="gemini-2.5-flash",
                prompt_tokens=210,
                completion_tokens=85,
                total_tokens=295,
                attempts=1,
            )

    app.dependency_overrides[get_settings] = lambda: _settings(configured=True)
    app.dependency_overrides[get_llm_client] = lambda: _StubLLM(
        {
            "answer": "DEV-101 is the most urgent issue right now.",
            "verifiedFacts": ["DEV-101 is URGENT/CRITICAL and 2 days overdue."],
            "recommendations": ["Pair with Ananya to resolve DEV-101 today."],
            "referencedIssues": ["DEV-101", "FAKE-999"],
            "groundingNote": "Grounded in DEV — Platform Core snapshot.",
        }
    )
    try:
        client = TestClient(app)
        res = client.post(
            "/api/v1/ai/assistant",
            headers=_headers(),
            json={
                "question": "Which issues are most urgent?",
                "context": _snapshot(),
                "mode": "llm",
            },
        )
        assert res.status_code == 200
        data = res.json()["data"]
        assert data["method"] == "llm"
        # Hallucinated key FAKE-999 must be filtered out
        assert data["response"]["referencedIssues"] == ["DEV-101"]
        assert data["telemetry"]["totalTokens"] == 295
    finally:
        app.dependency_overrides.clear()
