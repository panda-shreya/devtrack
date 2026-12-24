from fastapi import APIRouter, Depends, Request
from app.config import Settings, get_settings
from app.dependencies import verify_internal_service_secret
from app.routes.analyze import get_llm_client
from app.schemas.common import ApiSuccessEnvelope, ResponseMeta
from app.schemas.duplicates import (
    EmbedTextsRequest,
    EmbedTextsResponse,
    ExplainDuplicatesRequest,
    ExplainDuplicatesResponse,
)
from app.services.duplicate_detector import DuplicateDetectorService
from app.services.embedding_client import EmbeddingClient, HttpEmbeddingClient
from app.services.llm_client import LLMClient
from app.utils.exceptions import get_request_id

router = APIRouter(
    prefix="/api/v1/ai",
    tags=["ai"],
    dependencies=[Depends(verify_internal_service_secret)],
)


def get_embedding_client(settings: Settings = Depends(get_settings)) -> EmbeddingClient:
    """Provides configured async embedding client (overridable in tests)."""
    return HttpEmbeddingClient(settings)


@router.post(
    "/embeddings",
    response_model=ApiSuccessEnvelope[EmbedTextsResponse],
)
async def create_embeddings(
    request: Request,
    payload: EmbedTextsRequest,
    embedding_client: EmbeddingClient = Depends(get_embedding_client),
    llm_client: LLMClient = Depends(get_llm_client),
    settings: Settings = Depends(get_settings),
) -> ApiSuccessEnvelope[EmbedTextsResponse]:
    """Generates normalized 768-d vectors for issue content."""
    request_id = get_request_id(request)
    service = DuplicateDetectorService(embedding_client, llm_client, settings)
    result = await service.generate_embeddings(payload, request_id=request_id)
    return ApiSuccessEnvelope(
        data=result,
        meta=ResponseMeta(requestId=request_id),
    )


@router.post(
    "/duplicates/explain",
    response_model=ApiSuccessEnvelope[ExplainDuplicatesResponse],
)
async def explain_duplicate_candidates(
    request: Request,
    payload: ExplainDuplicatesRequest,
    embedding_client: EmbeddingClient = Depends(get_embedding_client),
    llm_client: LLMClient = Depends(get_llm_client),
    settings: Settings = Depends(get_settings),
) -> ApiSuccessEnvelope[ExplainDuplicatesResponse]:
    """Explains semantic similarity between a query issue and candidate duplicates."""
    request_id = get_request_id(request)
    service = DuplicateDetectorService(embedding_client, llm_client, settings)
    result = await service.explain_duplicates(payload, request_id=request_id)
    return ApiSuccessEnvelope(
        data=result,
        meta=ResponseMeta(requestId=request_id),
    )
