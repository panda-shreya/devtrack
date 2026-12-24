from fastapi import HTTPException, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from app.schemas.common import ApiErrorBody, ApiErrorDetail, ApiErrorEnvelope, ResponseMeta


class AIServiceError(Exception):
    """Base domain exception for predictable JSON error responses."""

    def __init__(
        self,
        *,
        status_code: int,
        code: str,
        message: str,
        details: list[ApiErrorDetail] | None = None,
    ) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.code = code
        self.message = message
        self.details = details or []


def get_request_id(request: Request) -> str:
    return getattr(request.state, "request_id", "unknown")


def build_error_response(
    request: Request,
    *,
    status_code: int,
    code: str,
    message: str,
    details: list[ApiErrorDetail] | None = None,
) -> JSONResponse:
    envelope = ApiErrorEnvelope(
        error=ApiErrorBody(code=code, message=message, details=details or []),
        meta=ResponseMeta(requestId=get_request_id(request)),
    )
    return JSONResponse(status_code=status_code, content=envelope.model_dump())


async def ai_service_error_handler(request: Request, exc: Exception) -> JSONResponse:
    assert isinstance(exc, AIServiceError)
    return build_error_response(
        request,
        status_code=exc.status_code,
        code=exc.code,
        message=exc.message,
        details=exc.details,
    )


async def validation_error_handler(request: Request, exc: Exception) -> JSONResponse:
    assert isinstance(exc, RequestValidationError)
    details = [
        ApiErrorDetail(
            field=".".join(str(part) for part in err.get("loc", [])) or "body",
            message=str(err.get("msg", "Invalid value")),
        )
        for err in exc.errors()
    ]
    return build_error_response(
        request,
        status_code=422,
        code="VALIDATION_ERROR",
        message="AI request payload validation failed",
        details=details,
    )


async def http_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    assert isinstance(exc, HTTPException)
    return build_error_response(
        request,
        status_code=exc.status_code,
        code="HTTP_ERROR",
        message=str(exc.detail),
    )


async def unhandled_exception_handler(request: Request, _exc: Exception) -> JSONResponse:
    return build_error_response(
        request,
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        code="INTERNAL_SERVER_ERROR",
        message="An unexpected AI service error occurred",
    )
