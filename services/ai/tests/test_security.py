from fastapi.testclient import TestClient
from app.config import get_settings
from app.main import app

client = TestClient(app)


def test_protected_status_rejects_missing_or_invalid_secret() -> None:
    missing = client.get("/api/v1/ai/status")
    assert missing.status_code == 401
    assert missing.json()["success"] is False
    assert missing.json()["error"]["code"] == "UNAUTHORIZED_INTERNAL_SERVICE"

    wrong = client.get(
        "/api/v1/ai/status",
        headers={"X-AI-Service-Secret": "wrong-secret"},
    )
    assert wrong.status_code == 401
    assert wrong.json()["error"]["code"] == "UNAUTHORIZED_INTERNAL_SERVICE"


def test_protected_status_allows_valid_secret() -> None:
    secret = get_settings().ai_service_secret
    res = client.get(
        "/api/v1/ai/status",
        headers={"X-AI-Service-Secret": secret, "X-Request-Id": "req-auth-1"},
    )
    assert res.status_code == 200
    assert res.headers["X-Request-Id"] == "req-auth-1"
    body = res.json()
    assert body["success"] is True
    assert body["data"]["service"] == "devtrack-ai"
