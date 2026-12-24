from typing import Literal
from pydantic import BaseModel, Field

IssueTypeValue = Literal["BUG", "FEATURE", "TASK", "IMPROVEMENT"]
IssuePriorityValue = Literal["LOW", "MEDIUM", "HIGH", "URGENT"]
IssueSeverityValue = Literal["LOW", "MEDIUM", "HIGH", "CRITICAL"]
IssueCategoryValue = Literal[
    "FRONTEND",
    "BACKEND",
    "DATABASE",
    "API",
    "AUTHENTICATION",
    "SECURITY",
    "PERFORMANCE",
    "INFRASTRUCTURE",
    "UI_UX",
]


class AnalyzeIssueRequest(BaseModel):
    """Unstructured bug or feature note submitted by a user via Express API."""

    description: str = Field(
        ...,
        min_length=10,
        max_length=8000,
        description="Unstructured bug report or engineering request text",
    )
    projectName: str | None = Field(
        default=None,
        max_length=120,
        description="Optional authorized project name for domain framing",
    )
    additionalContext: str | None = Field(
        default=None,
        max_length=2000,
        description="Optional environment, browser, or stack context",
    )


class AnalyzedIssueDraft(BaseModel):
    """Validated structured issue draft produced by the LLM before human review."""

    title: str = Field(..., min_length=3, max_length=200)
    description: str = Field(..., min_length=10, max_length=4000)
    type: IssueTypeValue
    category: IssueCategoryValue
    severity: IssueSeverityValue
    priority: IssuePriorityValue
    reproductionSteps: list[str] = Field(default_factory=list, max_length=15)
    expectedBehavior: str = Field(default="", max_length=1500)
    actualBehavior: str = Field(default="", max_length=1500)
    reasoning: str = Field(default="", max_length=1000)
    confidence: float = Field(default=0.8, ge=0.0, le=1.0)


class AITelemetry(BaseModel):
    """Observability metadata captured for every AI inference call."""

    provider: str
    model: str
    processingTimeMs: float
    promptTokens: int | None = None
    completionTokens: int | None = None
    totalTokens: int | None = None
    attempts: int
    requestId: str


class AnalyzeIssueResponse(BaseModel):
    draft: AnalyzedIssueDraft
    telemetry: AITelemetry
