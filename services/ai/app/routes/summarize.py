from fastapi import APIRouter, Depends, Request
from app.config import Settings, get_settings
from app.dependencies import verify_internal_service_secret
from app.routes.analyze import get_llm_client
from app.schemas.common import ApiSuccessEnvelope, ResponseMeta
from app.schemas.summarize import SummarizeDiscussionRequest, SummarizeDiscussionResponse
from app.services.discussion_summarizer import DiscussionSummarizerService
from app.services.llm_client import LLMClient
from app.utils.exceptions import get_request_id

router = APIRouter(
    prefix="/api/v1/ai",
    tags=["ai"],
    dependencies=[Depends(verify_internal_service_secret)],
)


@router.post(
    "/summarize",
    response_model=ApiSuccessEnvelope[SummarizeDiscussionResponse],
)
async def summarize_issue_discussion(
    request: Request,
    payload: SummarizeDiscussionRequest,
    llm_client: LLMClient = Depends(get_llm_client),
    settings: Settings = Depends(get_settings),
) -> ApiSuccessEnvelope[SummarizeDiscussionResponse]:
    """Summarizes an authorized issue's details and comments into decisions, questions, and actions."""
    request_id = get_request_id(request)
    summarizer = DiscussionSummarizerService(llm_client, settings)
    result = await summarizer.summarize(payload, request_id=request_id)
    return ApiSuccessEnvelope(
        data=result,
        meta=ResponseMeta(requestId=request_id),
    )
