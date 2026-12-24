from typing import Generic, TypeVar
from pydantic import BaseModel, Field

T = TypeVar("T")


class ResponseMeta(BaseModel):
    requestId: str


class ApiSuccessEnvelope(BaseModel, Generic[T]):
    success: bool = True
    data: T
    meta: ResponseMeta


class ApiErrorDetail(BaseModel):
    field: str | None = None
    message: str


class ApiErrorBody(BaseModel):
    code: str
    message: str
    details: list[ApiErrorDetail] = Field(default_factory=list)


class ApiErrorEnvelope(BaseModel):
    success: bool = False
    error: ApiErrorBody
    meta: ResponseMeta


class HealthPayload(BaseModel):
    service: str
    status: str
    version: str
    environment: str
    llmProvider: str
    llmModel: str
    embeddingModel: str
    llmConfigured: bool
    requestTimeoutSeconds: int
    timestamp: str
    uptimeSeconds: int
