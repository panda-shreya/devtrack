# Day 24 — AI Issue Generation (Human-in-the-Loop)

## Overview

Day 24 implements **Module 9: AI Issue Assistant** end-to-end across `@devtrack/shared`, `apps/api` (Express AI Gateway), `services/ai` (FastAPI `/api/v1/ai/analyze`), and `apps/web` (`AiIssueAssistantModal`). Users paste unstructured bug reports or feature requests, review and edit AI-generated structured fields, and explicitly confirm before persisting to PostgreSQL.

## Key Changes

- **Shared (`packages/shared/src/index.ts`)**: Exported `ISSUE_CATEGORIES` (`FRONTEND`, `BACKEND`, `DATABASE`, `API`, `AUTHENTICATION`, `SECURITY`, `PERFORMANCE`, `INFRASTRUCTURE`, `UI_UX`).
- **Backend (`apps/api`)**:
  - `src/config/env.ts`: Added `AI_SERVICE_URL`, `AI_SERVICE_SECRET`, and `AI_REQUEST_TIMEOUT_MS`.
  - `src/modules/ai/`: Added `HttpAIServiceClient` (forwards `X-AI-Service-Secret` & `X-Request-Id` with timeout and safe status mapping), `AiGatewayService` (verifies `projectId` belongs to `:workspaceId` before querying FastAPI), and rate-limited `POST /api/v1/workspaces/:workspaceId/ai/issues/draft`.
  - `src/modules/issues/`: Extended create/update validation, service, and repository to persist optional `aiCategory` in PostgreSQL.
- **Frontend (`apps/web`)**:
  - `src/lib/api/ai.api.ts`, `types.ts`, `schemas.ts`, `issues.api.ts`: Added `generateIssueDraft` client and `aiCategory` issue creation support.
  - `src/features/issues/components/ai-issue-assistant-modal.tsx`: Two-step **Prompt -> Human Review & Approve** modal combining reproduction steps, expected/actual behavior, category/severity/priority controls, and telemetry display (`model`, `processingTimeMs`, `totalTokens`).
  - `src/features/issues/components/issues-list-view.tsx` & `issue-detail-view.tsx`: Added the `AI Draft` launch button and `aiCategory` badges.
- **Tests**:
  - `apps/api/tests/ai-draft.test.ts`: Verified draft generation never auto-saves, human-approved save persists `aiCategory`, cross-workspace project leaks are blocked `404` before calling AI, outsiders receive `403`, and upstream `503` failures propagate cleanly.
  - `apps/web/tests/routes.test.mjs`: Registered `ai-issue-assistant-modal.tsx` and `ai.api.ts`.
