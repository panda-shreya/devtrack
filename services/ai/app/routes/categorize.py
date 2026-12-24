from fastapi import APIRouter, Depends, Request
from app.config import Settings, get_settings
from app.dependencies import verify_internal_service_secret
from app.routes.analyze import get_llm_client
from app.schemas.categorize import CategorizeIssueRequest, CategorizeIssueResponse
from app.schemas.common import ApiSuccessEnvelope, ResponseMeta
from app.services.issue_categorizer import IssueCategorizerService
from app.services.llm_client import LLMClient
from app.utils.exceptions import get_request_id

router = APIRouter(
    prefix="/api/v1/ai",
    tags=["ai"],
    dependencies=[Depends(verify_internal_service_secret)],
)


@router.post(
    "/categorize",
    response_model=ApiSuccessEnvelope[CategorizeIssueResponse],
)
async def categorize_issue(
    request: Request,
    payload: CategorizeIssueRequest,
    llm_client: LLMClient = Depends(get_llm_client),
    settings: Settings = Depends(get_settings),
) -> ApiSuccessEnvelope[CategorizeIssueResponse]:
    """Classifies an engineering issue into one of DevTrack's 9 technical categories."""
    request_id = get_request_id(request)
    categorizer = IssueCategorizerService(llm_client, settings)
    result = await categorizer.categorize(payload, request_id=request_id)
    return ApiSuccessEnvelope(
        data=result,
        meta=ResponseMeta(requestId=request_id),
    )
