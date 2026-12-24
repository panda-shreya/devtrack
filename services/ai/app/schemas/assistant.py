from typing import Literal
from pydantic import BaseModel, Field
from app.schemas.analyze import AITelemetry


class SnapshotIssueItem(BaseModel):
    key: str
    title: str
    status: str
    priority: str
    severity: str
    assigneeName: str | None = None
    dueDate: str | None = None
    daysOverdue: int | None = None


class DeveloperWorkloadItem(BaseModel):
    developerName: str
    openIssues: int
    urgentIssues: int
    overdueIssues: int


class ProjectSummarySnapshot(BaseModel):
    key: str
    name: str
    status: str
    deadline: str | None = None
    totalIssues: int
    openIssues: int
    overdueIssues: int


class ProjectContextSnapshot(BaseModel):
    """Verified, workspace-authorized metrics and active items extracted by Express."""

    scopeLabel: str
    generatedAt: str
    totalIssues: int
    openIssues: int
    completedIssues: int
    overdueIssuesCount: int
    statusCounts: dict[str, int] = Field(default_factory=dict)
    urgentIssues: list[SnapshotIssueItem] = Field(default_factory=list, max_length=25)
    overdueIssues: list[SnapshotIssueItem] = Field(default_factory=list, max_length=25)
    workloadByDeveloper: list[DeveloperWorkloadItem] = Field(default_factory=list, max_length=30)
    projects: list[ProjectSummarySnapshot] = Field(default_factory=list, max_length=30)


class ProjectAssistantRequest(BaseModel):
    question: str = Field(..., min_length=4, max_length=1500)
    context: ProjectContextSnapshot
    mode: Literal["auto", "llm", "heuristic"] = "auto"


class ProjectAssistantResponseBody(BaseModel):
    """Strictly separates database-verified facts from AI-generated recommendations."""

    answer: str = Field(..., min_length=5, max_length=3000)
    verifiedFacts: list[str] = Field(default_factory=list, max_length=10)
    recommendations: list[str] = Field(default_factory=list, max_length=10)
    referencedIssues: list[str] = Field(default_factory=list, max_length=20)
    groundingNote: str = Field(default="", max_length=400)


class ProjectAssistantResult(BaseModel):
    response: ProjectAssistantResponseBody
    method: Literal["llm", "heuristic"]
    telemetry: AITelemetry
