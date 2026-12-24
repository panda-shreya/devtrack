from typing import Literal
from pydantic import BaseModel, Field
from app.schemas.analyze import AITelemetry

EmbeddingMode = Literal["auto", "llm", "local"]
EmbeddingMethod = Literal["llm", "local"]


class EmbedTextsRequest(BaseModel):
    """Batch text embedding request submitted by DevTrack API for pgvector storage/search."""

    texts: list[str] = Field(..., min_length=1, max_length=32)
    mode: EmbeddingMode = Field(
        default="auto",
        description="auto uses configured provider embeddings or deterministic semantic hashing fallback when unconfigured",
    )


class EmbeddingItem(BaseModel):
    index: int
    contentHash: str
    embedding: list[float]


class EmbedTextsResponse(BaseModel):
    items: list[EmbeddingItem]
    dimensions: int
    model: str
    method: EmbeddingMethod
    telemetry: AITelemetry


class DuplicateCandidateInput(BaseModel):
    issueId: str
    key: str
    title: str
    description: str = ""
    status: str
    similarityScore: float = Field(..., ge=0.0, le=1.0)


class ExplainDuplicatesRequest(BaseModel):
    queryTitle: str = Field(..., min_length=3, max_length=200)
    queryDescription: str = Field(default="", max_length=8000)
    candidates: list[DuplicateCandidateInput] = Field(default_factory=list, max_length=10)
    mode: Literal["auto", "llm", "heuristic"] = "auto"


class DuplicateExplanationItem(BaseModel):
    issueId: str
    explanation: str
    overlapAreas: list[str] = Field(default_factory=list, max_length=6)
    recommendedAction: Literal[
        "REVIEW_POSSIBLE_DUPLICATE", "LIKELY_RELATED", "LIKELY_DISTINCT"
    ]


class ExplainDuplicatesResponse(BaseModel):
    explanations: list[DuplicateExplanationItem]
    method: Literal["llm", "heuristic"]
    telemetry: AITelemetry
