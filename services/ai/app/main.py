import time
from uuid import uuid4
from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.exceptions import RequestValidationError
from app.config import get_settings
from app.routes import (
    analyze_router,
    assistant_router,
    categorize_router,
    duplicates_router,
    health_router,
    prioritize_router,
    summarize_router,
)
from app.routes.health import SERVICE_VERSION
from app.utils.exceptions import (
    AIServiceError,
    ai_service_error_handler,
    http_exception_handler,
    unhandled_exception_handler,
    validation_error_handler,
)
from app.utils.logging import get_logger


def create_app() -> FastAPI:
    """Builds the FastAPI application with correlation logging and standard error handling."""
    settings = get_settings()
    logger = get_logger("devtrack-ai", settings.log_level)

    application = FastAPI(
        title="DevTrack AI Service",
        version=SERVICE_VERSION,
        description="Structured issue generation, classification, semantic duplicate detection, and summaries.",
    )

    @application.middleware("http")
    async def request_context_middleware(request: Request, call_next) -> Response:  # type: ignore[no-untyped-def]
        request_id = request.headers.get("X-Request-Id") or str(uuid4())
        request.state.request_id = request_id
        started = time.perf_counter()

        response: Response = await call_next(request)
        duration_ms = round((time.perf_counter() - started) * 1000, 2)
        response.headers["X-Request-Id"] = request_id

        logger.info(
            "http_request",
            extra={
                "structured": {
                    "request_id": request_id,
                    "method": request.method,
                    "path": request.url.path,
                    "status_code": response.status_code,
                    "duration_ms": duration_ms,
                }
            },
        )
        return response

    application.add_exception_handler(AIServiceError, ai_service_error_handler)
    application.add_exception_handler(RequestValidationError, validation_error_handler)
    application.add_exception_handler(HTTPException, http_exception_handler)
    application.add_exception_handler(Exception, unhandled_exception_handler)

    application.include_router(health_router)
    application.include_router(analyze_router)
    application.include_router(categorize_router)
    application.include_router(duplicates_router)
    application.include_router(summarize_router)
    application.include_router(assistant_router)
    application.include_router(prioritize_router)
    return application


app = create_app()
