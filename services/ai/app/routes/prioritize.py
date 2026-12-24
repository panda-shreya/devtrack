from fastapi import APIRouter, Depends, Request
from app.config import Settings, get_settings
from app.dependencies import verify_internal_service_secret
from app.routes.analyze import get_llm_client
from app.schemas.common import ApiSuccessEnvelope, ResponseMeta
from app.schemas.prioritize import PrioritizeIssuesRequest, PrioritizeIssuesResponse
from app.services.llm_client import LLMClient
from app.services.prioritizer import IssuePrioritizerService
from app.utils.exceptions import get_request_id

router = APIRouter(
    prefix="/api/v1/ai",
    tags=["ai"],
    dependencies=[Depends(verify_internal_service_secret)],
)


@router.post(
    "/prioritize",
    response_model=ApiSuccessEnvelope[PrioritizeIssuesResponse],
)
async def prioritize_issues(
    request: Request,
    payload: PrioritizeIssuesRequest,
    llm_client: LLMClient = Depends(get_llm_client),
    settings: Settings = Depends(get_settings),
) -> ApiSuccessEnvelope[PrioritizeIssuesResponse]:
    """Generates advisory priority recommendations using authorized project & workload signals."""
    request_id = get_request_id(request)
    service = IssuePrioritizerService(llm_client, settings)
    result = await service.prioritize(payload, request_id=request_id)
    return ApiSuccessEnvelope(
        data=result,
        meta=ResponseMeta(requestId=request_id),
    )
