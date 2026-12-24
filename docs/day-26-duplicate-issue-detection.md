# Day 26 — Semantic Duplicate Issue Detection

## Overview

Day 26 implements **Module 11: Semantic Duplicate Detection** using vector embeddings, PostgreSQL `pgvector` HNSW cosine similarity search, configurable thresholds, and AI/heuristic duplicate explanations without ever automatically merging or deleting issues.

## Key Changes

- **FastAPI AI Microservice (`services/ai`)**:
  - `app/schemas/duplicates.py`: Added `EmbedTextsRequest/Response` and `ExplainDuplicatesRequest/Response`.
  - `app/services/embedding_client.py`: Implemented `HttpEmbeddingClient` (Gemini `batchEmbedContents` & OpenAI `/embeddings` normalized to 768 dimensions) plus deterministic `generate_local_semantic_embedding` using domain concept clusters so paraphrase pairs match cleanly when no provider key is set.
  - `app/services/duplicate_detector.py`: Implemented `DuplicateDetectorService` generating embeddings and non-destructive duplicate explanations (`overlapAreas`, `recommendedAction`).
  - `app/routes/duplicates.py`: Exposed internal-secret-protected `POST /api/v1/ai/embeddings` and `POST /api/v1/ai/duplicates/explain`.
- **Express AI Gateway + pgvector Storage (`apps/api`)**:
  - `src/modules/ai/embedding-repository.ts`: Implemented `PrismaIssueEmbeddingRepository` writing `vector(768)` vectors into `"issue_embeddings"` and querying cosine similarity (`1 - (embedding <=> $1::vector)`) strictly filtered by `workspace_id` and active (`archived_at IS NULL`) issues.
  - `src/modules/ai/service.ts` & `routes.ts`: Added `POST /api/v1/workspaces/:workspaceId/ai/issues/duplicates` (batch-indexing only stale issues whose SHA-256 `contentHash` changed) and `POST /api/v1/workspaces/:workspaceId/ai/issues/:issueId/embed`.
- **Next.js UI (`apps/web`)**:
  - `src/features/issues/components/duplicate-matches-panel.tsx`: Reusable similarity listing with clickable issue links, match percentage, status badge, explanation, overlap tags, and threshold selector (`55%`, `72%`, `85%`).
  - Integrated into `CreateIssueModal`, `AiIssueAssistantModal` (Review step), and `IssueDetailView` (**Potential Duplicates** card).
