from typing import Literal
from pydantic import BaseModel, Field
from app.schemas.analyze import AITelemetry


class DiscussionCommentInput(BaseModel):
    authorName: str = Field(..., min_length=1, max_length=120)
    body: str = Field(..., min_length=1, max_length=5000)
    createdAt: str = Field(..., min_length=1, max_length=64)


class SummarizeDiscussionRequest(BaseModel):
    """Authorized issue details and chronological comment thread sent by Express API."""

    issueKey: str = Field(..., min_length=2, max_length=32)
    title: str = Field(..., min_length=3, max_length=200)
    description: str = Field(default="", max_length=8000)
    status: str = Field(default="TODO", max_length=32)
    priority: str = Field(default="MEDIUM", max_length=32)
    comments: list[DiscussionCommentInput] = Field(..., min_length=1, max_length=60)
    mode: Literal["auto", "llm", "heuristic"] = "auto"


class DiscussionSummary(BaseModel):
    """Structured discussion summary required by DevTrack Module 12."""

    mainProblem: str = Field(..., min_length=5, max_length=1500)
    importantFindings: list[str] = Field(default_factory=list, max_length=10)
    decisions: list[str] = Field(default_factory=list, max_length=10)
    outstandingQuestions: list[str] = Field(default_factory=list, max_length=10)
    suggestedNextActions: list[str] = Field(default_factory=list, max_length=10)


class SummarizeDiscussionResponse(BaseModel):
    summary: DiscussionSummary
    commentCount: int
    method: Literal["llm", "heuristic"]
    telemetry: AITelemetry
