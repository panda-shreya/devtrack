from datetime import datetime, timezone
import time
from fastapi import APIRouter, Depends, Request
from app.config import Settings, get_settings
from app.dependencies import verify_internal_service_secret
from app.schemas.common import ApiSuccessEnvelope, HealthPayload, ResponseMeta
from app.utils.exceptions import get_request_id

SERVICE_VERSION = "0.1.0"
_START_TIME = time.monotonic()

router = APIRouter()


def _build_health_payload(settings: Settings) -> HealthPayload:
    return HealthPayload(
        service="devtrack-ai",
        status="ok",
        version=SERVICE_VERSION,
        environment=settings.environment,
        llmProvider=settings.llm_provider,
        llmModel=settings.llm_model,
        embeddingModel=settings.embedding_model,
        llmConfigured=settings.llm_configured,
        requestTimeoutSeconds=settings.request_timeout_seconds,
        timestamp=datetime.now(timezone.utc).isoformat(),
        uptimeSeconds=int(time.monotonic() - _START_TIME),
    )


@router.get("/health", response_model=HealthPayload, tags=["health"])
async def liveness_health(settings: Settings = Depends(get_settings)) -> HealthPayload:
    """Public container and orchestrator liveness check."""
    return _build_health_payload(settings)


@router.get(
    "/api/v1/health",
    response_model=ApiSuccessEnvelope[HealthPayload],
    tags=["health"],
)
async def api_health(
    request: Request,
    settings: Settings = Depends(get_settings),
) -> ApiSuccessEnvelope[HealthPayload]:
    """Enveloped health response aligned with DevTrack REST API conventions."""
    return ApiSuccessEnvelope(
        data=_build_health_payload(settings),
        meta=ResponseMeta(requestId=get_request_id(request)),
    )


@router.get(
    "/api/v1/ai/status",
    response_model=ApiSuccessEnvelope[HealthPayload],
    dependencies=[Depends(verify_internal_service_secret)],
    tags=["ai"],
)
async def protected_service_status(
    request: Request,
    settings: Settings = Depends(get_settings),
) -> ApiSuccessEnvelope[HealthPayload]:
    """Authenticated internal readiness check for Express-to-FastAPI integration."""
    return ApiSuccessEnvelope(
        data=_build_health_payload(settings),
        meta=ResponseMeta(requestId=get_request_id(request)),
    )
