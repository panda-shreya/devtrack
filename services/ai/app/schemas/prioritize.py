from typing import Literal
from pydantic import BaseModel, Field
from app.schemas.analyze import AITelemetry

PriorityLevel = Literal["LOW", "MEDIUM", "HIGH", "URGENT"]
ProjectImportance = Literal["CRITICAL", "HIGH", "STANDARD"]


class PrioritizationCandidateInput(BaseModel):
    issueId: str = Field(..., min_length=1, max_length=64)
    key: str = Field(..., min_length=2, max_length=32)
    title: str = Field(..., min_length=1, max_length=300)
    description: str = Field(default="", max_length=4000)
    type: str = Field(default="TASK", max_length=32)
    status: str = Field(default="TODO", max_length=32)
    currentPriority: PriorityLevel
    severity: str = Field(default="MEDIUM", max_length=32)
    category: str | None = Field(default=None, max_length=64)
    dueDate: str | None = None
    daysUntilDue: int | None = None
    isOverdue: bool = False
    isBlocked: bool = False
    blockingCount: int = Field(default=0, ge=0, le=50)
    dependencies: list[str] = Field(default_factory=list, max_length=15)
    affectedUsersCount: int | None = Field(default=None, ge=0, le=100_000_000)
    projectKey: str = Field(..., min_length=1, max_length=20)
    projectName: str = Field(..., min_length=1, max_length=120)
    projectImportance: ProjectImportance = "STANDARD"
    assigneeName: str | None = None
    assigneeOpenIssuesCount: int | None = Field(default=None, ge=0, le=500)


class PrioritizeDeveloperLoad(BaseModel):
    developerName: str = Field(..., min_length=1, max_length=120)
    openIssues: int = Field(..., ge=0, le=500)


class PrioritizeIssuesRequest(BaseModel):
    scopeLabel: str = Field(..., min_length=1, max_length=150)
    issues: list[PrioritizationCandidateInput] = Field(..., min_length=1, max_length=25)
    availableDevelopers: list[PrioritizeDeveloperLoad] = Field(default_factory=list, max_length=30)
    mode: Literal["auto", "llm", "heuristic"] = "auto"


class PrioritizationRecommendationItem(BaseModel):
    issueId: str
    key: str
    currentPriority: PriorityLevel
    recommendedPriority: PriorityLevel
    priorityChanged: bool
    urgencyScore: int = Field(..., ge=0, le=100)
    reasons: list[str] = Field(..., min_length=1, max_length=6)
    suggestedAction: str = Field(..., min_length=5, max_length=400)
    suggestedAssignee: str | None = None
    requiresReview: bool = True


class _LLMPrioritizationEnvelope(BaseModel):
    recommendations: list[PrioritizationRecommendationItem] = Field(..., min_length=1, max_length=25)


class PrioritizeIssuesResponse(BaseModel):
    recommendations: list[PrioritizationRecommendationItem]
    method: Literal["llm", "heuristic"]
    telemetry: AITelemetry
    advisoryNote: str = (
        "Advisory prioritization only — DevTrack does not automatically reassign issues or mutate priority without user confirmation."
    )
