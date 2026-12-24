from fastapi import APIRouter, Depends, Request
from app.config import Settings, get_settings
from app.dependencies import verify_internal_service_secret
from app.routes.analyze import get_llm_client
from app.schemas.assistant import ProjectAssistantRequest, ProjectAssistantResult
from app.schemas.common import ApiSuccessEnvelope, ResponseMeta
from app.services.llm_client import LLMClient
from app.services.project_assistant import ProjectAssistantService
from app.utils.exceptions import get_request_id

router = APIRouter(
    prefix="/api/v1/ai",
    tags=["ai"],
    dependencies=[Depends(verify_internal_service_secret)],
)


@router.post(
    "/assistant",
    response_model=ApiSuccessEnvelope[ProjectAssistantResult],
)
async def ask_project_assistant(
    request: Request,
    payload: ProjectAssistantRequest,
    llm_client: LLMClient = Depends(get_llm_client),
    settings: Settings = Depends(get_settings),
) -> ApiSuccessEnvelope[ProjectAssistantResult]:
    """Answers project questions grounded strictly in authorized workspace/project data."""
    request_id = get_request_id(request)
    assistant = ProjectAssistantService(llm_client, settings)
    result = await assistant.answer_question(payload, request_id=request_id)
    return ApiSuccessEnvelope(
        data=result,
        meta=ResponseMeta(requestId=request_id),
    )
