# Day 27 — AI Discussion Summarisation

## Overview

Day 27 implements **Module 12: AI Discussion Summarization**, transforming multi-comment issue threads into structured engineering takeaways (`mainProblem`, `importantFindings`, `decisions`, `outstandingQuestions`, `suggestedNextActions`) grounded exclusively in workspace-authorized database records.

## Key Changes

- **FastAPI AI Service (`services/ai`)**:
  - `app/schemas/summarize.py`: Added `DiscussionCommentInput`, `SummarizeDiscussionRequest`, `DiscussionSummary`, and `SummarizeDiscussionResponse`.
  - `app/services/discussion_summarizer.py`: Implemented `DiscussionSummarizerService` supporting structured LLM output (`llm` mode) and a deterministic sentence-cue `heuristic` fallback when `LLM_API_KEY` is unconfigured.
  - `app/routes/summarize.py` & `app/main.py`: Exposed internal-secret-protected `POST /api/v1/ai/summarize`.
- **Express AI Gateway (`apps/api`)**:
  - `src/modules/ai/service.ts` & `routes.ts`: Added `POST /api/v1/workspaces/:workspaceId/ai/issues/:issueId/summarize` (supporting both UUIDs and issue keys via `issueRefParamsSchema`). Express fetches the authorized issue and chronological comments directly from PostgreSQL—rejecting unauthenticated, non-member, cross-workspace (`404`), and comment-free (`400`) requests before touching FastAPI.
- **Next.js UI (`apps/web`)**:
  - `src/lib/types.ts` & `src/lib/api/ai.api.ts`: Added `summarizeIssueDiscussion` client.
  - `src/features/issues/components/issue-comments-panel.tsx`: Added the **Summarize Thread** action button and collapsible `AiCallout` summary card showing all 5 required structured sections plus model telemetry.
