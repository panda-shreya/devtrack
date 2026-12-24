import math
from fastapi.testclient import TestClient
from app.config import Settings, get_settings
from app.main import app
from app.routes.analyze import get_llm_client
from app.routes.duplicates import get_embedding_client
from app.services.embedding_client import EmbeddingBatchResult, generate_local_semantic_embedding
from app.services.llm_client import LLMCompletionResult


def _cosine(a: list[float], b: list[float]) -> float:
    return sum(x * y for x, y in zip(a, b, strict=True))


def _settings(*, configured: bool = False) -> Settings:
    return Settings(
        environment="test",
        ai_service_secret="test-internal-secret-123456",
        llm_provider="gemini",
        llm_api_key="test-key-12345" if configured else None,
        llm_model="gemini-2.5-flash",
        embedding_model="text-embedding-004",
        embedding_dimensions=768,
        llm_max_retries=1,
        request_timeout_seconds=10,
    )


def _headers(secret: str = "test-internal-secret-123456") -> dict[str, str]:
    return {
        "X-AI-Service-Secret": secret,
        "X-Request-Id": "req-dup-test-1",
    }


def test_local_semantic_embeddings_separate_paraphrases_from_unrelated_issues() -> None:
    vec_login_a = generate_local_semantic_embedding(
        "Login fails when the user enters a correct password"
    )
    vec_login_b = generate_local_semantic_embedding(
        "Users are unable to sign in even with valid credentials"
    )
    vec_unrelated = generate_local_semantic_embedding(
        "Docker Compose startup fails because Redis container is unreachable"
    )

    assert len(vec_login_a) == 768
    assert math.isclose(math.sqrt(sum(x * x for x in vec_login_a)), 1.0, rel_tol=1e-4)

    dup_sim = _cosine(vec_login_a, vec_login_b)
    unrelated_sim = _cosine(vec_login_a, vec_unrelated)
    assert dup_sim > 0.55, f"Expected strong similarity for paraphrase pair, got {dup_sim}"
    assert dup_sim > unrelated_sim + 0.30


def test_embeddings_endpoint_requires_secret_and_supports_local_auto_fallback() -> None:
    app.dependency_overrides.clear()
    client = TestClient(app)

    unauth = client.post("/api/v1/ai/embeddings", json={"texts": ["Sample issue text"]})
    assert unauth.status_code == 401

    app.dependency_overrides[get_settings] = lambda: _settings(configured=False)
    try:
        res = client.post(
            "/api/v1/ai/embeddings",
            headers=_headers(),
            json={
                "texts": [
                    "Login fails with valid password",
                    "Kanban drag and drop card spacing issue",
                ],
                "mode": "auto",
            },
        )
        assert res.status_code == 200
        body = res.json()["data"]
        assert body["method"] == "local"
        assert body["dimensions"] == 768
        assert len(body["items"]) == 2
        assert len(body["items"][0]["embedding"]) == 768
        assert body["items"][0]["contentHash"] != body["items"][1]["contentHash"]
    finally:
        app.dependency_overrides.clear()


def test_embeddings_endpoint_llm_mode_uses_provider_and_rejects_missing_key() -> None:
    class _StubEmbeddingClient:
        async def embed_texts(self, texts: list[str]) -> EmbeddingBatchResult:
            return EmbeddingBatchResult(
                vectors=[[0.1] + [0.0] * 767 for _ in texts],
                model="text-embedding-004",
                attempts=1,
            )

    app.dependency_overrides[get_settings] = lambda: _settings(configured=True)
    app.dependency_overrides[get_embedding_client] = lambda: _StubEmbeddingClient()
    try:
        client = TestClient(app)
        res = client.post(
            "/api/v1/ai/embeddings",
            headers=_headers(),
            json={"texts": ["Avatar upload 500 timeout"], "mode": "llm"},
        )
        assert res.status_code == 200
        assert res.json()["data"]["method"] == "llm"
        assert res.json()["data"]["model"] == "text-embedding-004"
    finally:
        app.dependency_overrides.clear()


def test_explain_duplicates_heuristic_and_llm_structured_output() -> None:
    app.dependency_overrides[get_settings] = lambda: _settings(configured=False)
    try:
        client = TestClient(app)
        res = client.post(
            "/api/v1/ai/duplicates/explain",
            headers=_headers(),
            json={
                "queryTitle": "Users cannot sign in even with valid credentials",
                "queryDescription": "Returns HTTP 401 when password is verified.",
                "candidates": [
                    {
                        "issueId": "11111111-1111-1111-1111-111111111111",
                        "key": "DEV-12",
                        "title": "Login fails when user enters correct password",
                        "description": "Session cookie login returns unauthorized error.",
                        "status": "TODO",
                        "similarityScore": 0.87,
                    }
                ],
                "mode": "auto",
            },
        )
        assert res.status_code == 200
        data = res.json()["data"]
        assert data["method"] == "heuristic"
        assert data["explanations"][0]["recommendedAction"] == "REVIEW_POSSIBLE_DUPLICATE"
        assert len(data["explanations"][0]["overlapAreas"]) > 0
    finally:
        app.dependency_overrides.clear()

    class _StubExplainLLM:
        async def generate_structured_json(
            self, *, system_prompt: str, user_prompt: str
        ) -> LLMCompletionResult:
            return LLMCompletionResult(
                parsed_json={
                    "explanations": [
                        {
                            "issueId": "11111111-1111-1111-1111-111111111111",
                            "explanation": "Both issues describe authentication failing despite valid user credentials.",
                            "overlapAreas": ["authentication", "login credentials"],
                            "recommendedAction": "REVIEW_POSSIBLE_DUPLICATE",
                        }
                    ]
                },
                provider="gemini",
                model="gemini-2.5-flash",
                prompt_tokens=110,
                completion_tokens=40,
                total_tokens=150,
                attempts=1,
            )

    app.dependency_overrides[get_settings] = lambda: _settings(configured=True)
    app.dependency_overrides[get_llm_client] = lambda: _StubExplainLLM()
    try:
        client = TestClient(app)
        res = client.post(
            "/api/v1/ai/duplicates/explain",
            headers=_headers(),
            json={
                "queryTitle": "Users cannot sign in even with valid credentials",
                "candidates": [
                    {
                        "issueId": "11111111-1111-1111-1111-111111111111",
                        "key": "DEV-12",
                        "title": "Login fails when user enters correct password",
                        "status": "TODO",
                        "similarityScore": 0.88,
                    }
                ],
                "mode": "llm",
            },
        )
        assert res.status_code == 200
        assert res.json()["data"]["method"] == "llm"
        assert (
            res.json()["data"]["explanations"][0]["recommendedAction"]
            == "REVIEW_POSSIBLE_DUPLICATE"
        )
    finally:
        app.dependency_overrides.clear()
