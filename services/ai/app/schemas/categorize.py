from typing import Literal
from pydantic import BaseModel, Field
from app.schemas.analyze import AITelemetry, IssueCategoryValue, IssueTypeValue

CategorizeMode = Literal["auto", "llm", "heuristic"]
CategorizeMethod = Literal["llm", "heuristic"]


class CategorizeIssueRequest(BaseModel):
    """Issue payload submitted by Express API for automatic technical category classification."""

    title: str = Field(..., min_length=3, max_length=200)
    description: str = Field(default="", max_length=8000)
    issueType: IssueTypeValue | None = None
    labels: list[str] = Field(default_factory=list, max_length=15)
    projectName: str | None = Field(default=None, max_length=120)
    mode: CategorizeMode = Field(
        default="auto",
        description="auto uses LLM when configured or deterministic heuristic rules; llm requires LLM_API_KEY; heuristic runs local weighted rules",
    )


class CategorizePrediction(BaseModel):
    """Validated structured classification output across DevTrack's 9 engineering categories."""

    category: IssueCategoryValue
    confidence: float = Field(..., ge=0.0, le=1.0)
    secondaryCategory: IssueCategoryValue | None = None
    matchedSignals: list[str] = Field(default_factory=list, max_length=10)
    reasoning: str = Field(..., min_length=5, max_length=1000)


class CategorizeIssueResponse(BaseModel):
    prediction: CategorizePrediction
    method: CategorizeMethod
    telemetry: AITelemetry
