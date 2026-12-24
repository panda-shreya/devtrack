# Day 25 — Automatic Issue Categorisation

## Overview

Day 25 implements **Module 10: AI Categorization** across `services/ai`, `apps/api`, and `apps/web`, classifying issues into DevTrack's 9 engineering domains (`FRONTEND`, `BACKEND`, `DATABASE`, `API`, `AUTHENTICATION`, `SECURITY`, `PERFORMANCE`, `INFRASTRUCTURE`, `UI_UX`) with validated structured output, confidence scores, matched signals, and human-controlled confirmation.

## Key Changes

- **FastAPI Categorization Service (`services/ai`)**:
  - `app/schemas/categorize.py`: Added `CategorizeIssueRequest`, `CategorizePrediction`, and `CategorizeIssueResponse`.
  - `app/services/issue_categorizer.py`: Implemented `HeuristicCategoryClassifier` (weighted multi-signal regex classifier across title, labels, and description) alongside `IssueCategorizerService` (`auto`, `llm`, and `heuristic` modes) using explicit cross-domain disambiguation rules (`SECURITY` vs `AUTHENTICATION`, `DATABASE` vs `PERFORMANCE`, `FRONTEND` vs `UI_UX`).
  - `app/routes/categorize.py` & `app/main.py`: Exposed internal-secret-protected `POST /api/v1/ai/categorize`.
- **45-Issue Evaluation Benchmark (`services/ai/tests`)**:
  - `tests/fixtures/categorization_benchmark.py` & `tests/test_categorize.py`: Evaluated the classifier across **45 labeled engineering issue descriptions (5 per category)**.
  - Initial run scored **43/45 (95.6%)** and uncovered two regex boundary defects (`\b500\b` matching `"1,500"` and bare `\bcolumn\b` matching Kanban columns). After tuning those rules, accuracy rose to **44/45 (97.8%)** with >= 4/5 across every category.
- **Express AI Gateway (`apps/api`)**:
  - `src/modules/ai/client.ts`: Refactored shared `postToAiService` helper and added `categorizeIssue(...)`.
  - `src/modules/ai/validator.ts`, `service.ts`, `controller.ts`, `routes.ts`: Exposed rate-limited `POST /api/v1/workspaces/:workspaceId/ai/issues/categorize` enforcing RBAC (`CREATE_ISSUE`) and workspace-scoped `projectId` ownership before calling FastAPI.
- **Next.js UI (`apps/web`)**:
  - `src/lib/types.ts`, `src/lib/schemas.ts`, `src/lib/api/ai.api.ts`, `src/lib/api/issues.api.ts`: Added `categorizeIssue` client and `aiCategory` update support.
  - `src/features/issues/components/create-issue-modal.tsx`: Added optional **Category** selector with **Auto-Categorize** suggestion preview.
  - `src/features/issues/components/issue-detail-view.tsx`: Added editable **Category** dropdown and **AI Suggest** review card (**Apply** / **Dismiss** before saving).
