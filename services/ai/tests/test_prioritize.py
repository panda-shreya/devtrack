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


def _headers() -> dict[str, str]:
    return {
        "X-AI-Service-Secret": "test-internal-secret-123456",
        "X-Request-Id": "req-prioritize-test-1",
    }


def test_prioritize_weighs_severity_deadline_blocking_affected_users_and_importance() -> None:
    app.dependency_overrides[get_settings] = lambda: _settings(configured=False)
    try:
        client = TestClient(app)
        res = client.post(
            "/api/v1/ai/prioritize",
            headers=_headers(),
            json={
                "scopeLabel": "CORE — Core Platform",
                "availableDevelopers": [
                    {"developerName": "Alice Chen", "openIssues": 7},
                    {"developerName": "Bob Patel", "openIssues": 1},
                ],
                "issues": [
                    {
                        "issueId": "11111111-1111-4111-8111-111111111111",
                        "key": "CORE-101",
                        "title": "Auth login fails for 1200 users on refresh token expiry",
                        "description": "Blocks mobile release and affects authentication flow.",
                        "type": "BUG",
                        "status": "TODO",
                        "currentPriority": "MEDIUM",
                        "severity": "CRITICAL",
                        "category": "BACKEND",
                        "daysUntilDue": 1,
                        "isOverdue": False,
                        "isBlocked": False,
                        "blockingCount": 2,
                        "dependencies": ["CORE-104"],
                        "affectedUsersCount": 1200,
                        "projectKey": "CORE",
                        "projectName": "Core Platform",
                        "projectImportance": "CRITICAL",
                        "assigneeName": None,
                    },
                    {
                        "issueId": "22222222-2222-4222-8222-222222222222",
                        "key": "CORE-102",
                        "title": "Adjust footer padding on settings page",
                        "description": "Minor visual tweak.",
                        "type": "IMPROVEMENT",
                        "status": "BACKLOG",
                        "currentPriority": "LOW",
                        "severity": "LOW",
                        "daysUntilDue": 20,
                        "isOverdue": False,
                        "isBlocked": False,
                        "blockingCount": 0,
                        "dependencies": [],
                        "projectKey": "CORE",
                        "projectName": "Core Platform",
                        "projectImportance": "STANDARD",
                        "assigneeName": "Bob Patel",
                        "assigneeOpenIssuesCount": 1,
                    },
                ],
                "mode": "auto",
            },
        )
        assert res.status_code == 200
        body = res.json()
        assert body["data"]["method"] == "heuristic"
        recs = body["data"]["recommendations"]
        assert len(recs) == 2
        assert recs[0]["key"] == "CORE-101"
        assert recs[0]["recommendedPriority"] == "URGENT"
        assert recs[0]["priorityChanged"] is True
        assert recs[0]["requiresReview"] is True
        assert recs[0]["suggestedAssignee"] == "Bob Patel"
        assert any("1200" in reason for reason in recs[0]["reasons"])
        assert recs[1]["key"] == "CORE-102"
        assert recs[1]["recommendedPriority"] == "LOW"
    finally:
        app.dependency_overrides.clear()


def test_prioritize_llm_strips_unverified_issue_ids_and_enforces_requires_review() -> None:
    class StubLlm:
        async def generate_structured_json(self, **_kwargs):
            return LLMCompletionResult(
                parsed_json={
                    "recommendations": [
                        {
                            "issueId": "11111111-1111-4111-8111-111111111111",
                            "key": "CORE-101",
                            "currentPriority": "LOW",
                            "recommendedPriority": "HIGH",
                            "priorityChanged": True,
                            "urgencyScore": 72,
                            "reasons": [
                                "Blocks CORE-105 and due date is approaching.",
                                "Affects backend auth workflow.",
                            ],
                            "suggestedAction": "Assign to available backend developer Bob Patel.",
                            "suggestedAssignee": "Bob Patel",
                            "requiresReview": False,  # Server must force True
                        },
                        {
                            "issueId": "99999999-9999-4999-8999-999999999999",
                            "key": "FAKE-999",
                            "currentPriority": "LOW",
                            "recommendedPriority": "URGENT",
                            "priorityChanged": True,
                            "urgencyScore": 99,
                            "reasons": ["Hallucinated item"],
                            "suggestedAction": "Should be discarded",
                            "requiresReview": False,
                        },
                    ]
                },
                provider="gemini",
                model="gemini-2.5-flash",
                prompt_tokens=200,
                completion_tokens=90,
                total_tokens=290,
                attempts=1,
            )

    app.dependency_overrides[get_settings] = lambda: _settings(configured=True)
    app.dependency_overrides[get_llm_client] = lambda: StubLlm()
    try:
        client = TestClient(app)
        res = client.post(
            "/api/v1/ai/prioritize",
            headers=_headers(),
            json={
                "scopeLabel": "CORE",
                "availableDevelopers": [{"developerName": "Bob Patel", "openIssues": 1}],
                "issues": [
                    {
                        "issueId": "11111111-1111-4111-8111-111111111111",
                        "key": "CORE-101",
                        "title": "Blocked token rotation",
                        "description": "Blocks CORE-105",
                        "currentPriority": "LOW",
                        "severity": "HIGH",
                        "projectKey": "CORE",
                        "projectName": "Core",
                    }
                ],
                "mode": "llm",
            },
        )
        assert res.status_code == 200
        data = res.json()["data"]
        assert data["method"] == "llm"
        assert len(data["recommendations"]) == 1
        assert data["recommendations"][0]["key"] == "CORE-101"
        assert data["recommendations"][0]["requiresReview"] is True
        assert data["telemetry"]["totalTokens"] == 290
    finally:
        app.dependency_overrides.clear()
