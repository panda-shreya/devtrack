from fastapi import APIRouter, Depends, Request
from app.config import Settings, get_settings
from app.dependencies import verify_internal_service_secret
from app.schemas.analyze import AnalyzeIssueRequest, AnalyzeIssueResponse
from app.schemas.common import ApiSuccessEnvelope, ResponseMeta
from app.services.issue_analyzer import IssueAnalyzerService
from app.services.llm_client import HttpLLMClient, LLMClient
from app.utils.exceptions import get_request_id

router = APIRouter(
    prefix="/api/v1/ai",
    tags=["ai"],
    dependencies=[Depends(verify_internal_service_secret)],
)


def get_llm_client(settings: Settings = Depends(get_settings)) -> LLMClient:
    """Provides configured async LLM client (overridable in unit/integration tests)."""
    return HttpLLMClient(settings)


@router.post(
    "/analyze",
    response_model=ApiSuccessEnvelope[AnalyzeIssueResponse],
)
async def analyze_unstructured_issue(
    request: Request,
    payload: AnalyzeIssueRequest,
    llm_client: LLMClient = Depends(get_llm_client),
    settings: Settings = Depends(get_settings),
) -> ApiSuccessEnvelope[AnalyzeIssueResponse]:
    """Converts an unstructured bug report into a validated DevTrack issue draft + telemetry."""
    request_id = get_request_id(request)
    analyzer = IssueAnalyzerService(llm_client, log_level=settings.log_level)
    result = await analyzer.analyze(payload, request_id=request_id)
    return ApiSuccessEnvelope(
        data=result,
        meta=ResponseMeta(requestId=request_id),
    )
