from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_health_check_liveness() -> None:
    response = client.get("/health", headers={"X-Request-Id": "req-health-1"})
    assert response.status_code == 200
    assert response.headers["X-Request-Id"] == "req-health-1"

    body = response.json()
    assert body["service"] == "devtrack-ai"
    assert body["status"] == "ok"
    assert body["version"] == "0.1.0"
    assert isinstance(body["timestamp"], str)
    assert isinstance(body["uptimeSeconds"], int)
    assert body["llmProvider"] == "gemini"
    assert isinstance(body["llmConfigured"], bool)


def test_api_v1_health_envelope() -> None:
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    assert "X-Request-Id" in response.headers

    envelope = response.json()
    assert envelope["success"] is True
    assert envelope["data"]["service"] == "devtrack-ai"
    assert envelope["meta"]["requestId"] == response.headers["X-Request-Id"]
