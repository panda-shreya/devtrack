import json
from collections import defaultdict
from fastapi.testclient import TestClient
from app.config import Settings, get_settings
from app.main import app
from app.routes.analyze import get_llm_client
from app.services.issue_categorizer import HeuristicCategoryClassifier
from app.services.llm_client import LLMCompletionResult
from tests.fixtures.categorization_benchmark import CATEGORIZATION_BENCHMARK


class _StubLLMClient:
    def __init__(self, payload: dict[str, object]) -> None:
        self._payload = payload
        self.calls: list[tuple[str, str]] = []

    async def generate_structured_json(
        self, *, system_prompt: str, user_prompt: str
    ) -> LLMCompletionResult:
        self.calls.append((system_prompt, user_prompt))
        return LLMCompletionResult(
            parsed_json=self._payload,
            provider="gemini",
            model="gemini-2.5-flash",
            prompt_tokens=95,
            completion_tokens=42,
            total_tokens=137,
            attempts=1,
        )


def _settings(*, configured: bool = True) -> Settings:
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
        "X-Request-Id": "req-cat-test-1",
    }


def test_categorizer_benchmark_across_45_labeled_issues() -> None:
    """
    Evaluates the tuned multi-signal classifier across 45 labeled engineering issues
    (5 per category across all 9 categories) and enforces strict overall & per-class accuracy.
    """
    assert len(CATEGORIZATION_BENCHMARK) == 45
    classifier = HeuristicCategoryClassifier()

    per_class_total: dict[str, int] = defaultdict(int)
    per_class_correct: dict[str, int] = defaultdict(int)
    failures: list[str] = []

    for sample in CATEGORIZATION_BENCHMARK:
        result = classifier.classify(
            title=sample.title,
            description=sample.description,
            labels=list(sample.labels),
        )
        per_class_total[sample.expected_category] += 1
        if result.prediction.category == sample.expected_category:
            per_class_correct[sample.expected_category] += 1
        else:
            failures.append(
                f"{sample.sample_id}: expected={sample.expected_category}, "
                f"predicted={result.prediction.category} (conf={result.prediction.confidence})"
            )

    total_correct = sum(per_class_correct.values())
    accuracy = total_correct / len(CATEGORIZATION_BENCHMARK)

    print(
        f"\n[Categorization Benchmark] Overall Accuracy: {total_correct}/{len(CATEGORIZATION_BENCHMARK)} "
        f"({accuracy * 100:.1f}%)"
    )
    for category, total in sorted(per_class_total.items()):
        correct = per_class_correct[category]
        print(f"  - {category}: {correct}/{total}")
    if failures:
        print("  Misclassified:", json.dumps(failures, indent=2))

    assert accuracy >= 0.90, f"Accuracy {accuracy:.2f} below 90% threshold. Failures: {failures}"
    for category, total in per_class_total.items():
        assert per_class_correct[category] >= total - 1, (
            f"Category {category} scored {per_class_correct[category]}/{total}"
        )


def test_categorize_endpoint_requires_internal_secret() -> None:
    app.dependency_overrides.clear()
    client = TestClient(app)
    res = client.post(
        "/api/v1/ai/categorize",
        json={"title": "Login fails on valid credentials"},
    )
    assert res.status_code == 401
    assert res.json()["error"]["code"] == "UNAUTHORIZED_INTERNAL_SERVICE"


def test_categorize_endpoint_llm_success() -> None:
    stub = _StubLLMClient(
        {
            "category": "SECURITY",
            "confidence": 0.94,
            "secondaryCategory": "API",
            "matchedSignals": ["IDOR", "RBAC bypass"],
            "reasoning": "Missing workspace membership check exposes private project data across tenants.",
        }
    )
    app.dependency_overrides[get_settings] = lambda: _settings(configured=True)
    app.dependency_overrides[get_llm_client] = lambda: stub
    try:
        client = TestClient(app)
        res = client.post(
            "/api/v1/ai/categorize",
            headers=_headers(),
            json={
                "title": "Cross-workspace IDOR exposes another tenant's private project",
                "description": "Passing workspace B project UUID skips RBAC checks.",
                "issueType": "BUG",
                "labels": ["security", "rbac"],
                "projectName": "DEV — Platform Core",
                "mode": "llm",
            },
        )
        assert res.status_code == 200
        body = res.json()
        assert body["success"] is True
        assert body["data"]["method"] == "llm"
        assert body["data"]["prediction"]["category"] == "SECURITY"
        assert body["data"]["prediction"]["secondaryCategory"] == "API"
        assert body["data"]["telemetry"]["totalTokens"] == 137
        assert len(stub.calls) == 1
        assert "Heuristic Prior Signal: SECURITY" in stub.calls[0][1]
    finally:
        app.dependency_overrides.clear()


def test_categorize_rejects_invalid_llm_category_enum() -> None:
    stub = _StubLLMClient(
        {
            "category": "MARKETING",
            "confidence": 0.75,
            "reasoning": "Invalid enum test.",
        }
    )
    app.dependency_overrides[get_settings] = lambda: _settings(configured=True)
    app.dependency_overrides[get_llm_client] = lambda: stub
    try:
        client = TestClient(app)
        res = client.post(
            "/api/v1/ai/categorize",
            headers=_headers(),
            json={"title": "Landing page copy update", "mode": "llm"},
        )
        assert res.status_code == 502
        assert res.json()["error"]["code"] == "AI_INVALID_STRUCTURED_OUTPUT"
    finally:
        app.dependency_overrides.clear()


def test_categorize_auto_mode_falls_back_transparently_when_unconfigured() -> None:
    app.dependency_overrides[get_settings] = lambda: _settings(configured=False)
    try:
        client = TestClient(app)
        res = client.post(
            "/api/v1/ai/categorize",
            headers=_headers(),
            json={
                "title": "PostgreSQL connection pool exhausted during Prisma migration",
                "description": "Foreign key index migration triggers database deadlock.",
                "mode": "auto",
            },
        )
        assert res.status_code == 200
        data = res.json()["data"]
        assert data["method"] == "heuristic"
        assert data["prediction"]["category"] == "DATABASE"
        assert data["telemetry"]["provider"] == "local-rules"
        assert data["telemetry"]["model"] == "heuristic-v1"
    finally:
        app.dependency_overrides.clear()


def test_categorize_llm_mode_returns_503_when_unconfigured() -> None:
    app.dependency_overrides[get_settings] = lambda: _settings(configured=False)
    try:
        client = TestClient(app)
        res = client.post(
            "/api/v1/ai/categorize",
            headers=_headers(),
            json={
                "title": "PostgreSQL deadlock on parallel issue updates",
                "mode": "llm",
            },
        )
        assert res.status_code == 503
        assert res.json()["error"]["code"] == "AI_PROVIDER_NOT_CONFIGURED"
    finally:
        app.dependency_overrides.clear()
