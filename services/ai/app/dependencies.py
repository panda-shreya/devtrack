import hmac
from fastapi import Depends, Header, status
from app.config import Settings, get_settings
from app.utils.exceptions import AIServiceError


async def verify_internal_service_secret(
    x_ai_service_secret: str | None = Header(default=None, alias="X-AI-Service-Secret"),
    settings: Settings = Depends(get_settings),
) -> None:
    """
    Guards private AI endpoints so only authorized DevTrack backend workers/API instances
    can invoke LLM or embedding operations.
    """
    if not x_ai_service_secret or not hmac.compare_digest(
        x_ai_service_secret, settings.ai_service_secret
    ):
        raise AIServiceError(
            status_code=status.HTTP_401_UNAUTHORIZED,
            code="UNAUTHORIZED_INTERNAL_SERVICE",
            message="Missing or invalid X-AI-Service-Secret header",
        )
