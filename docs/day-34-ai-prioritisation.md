# Day 34 — AI Task Prioritisation Engine

## Overview

Day 34 adds an advisory **AI Prioritisation Engine** across `services/ai`, `apps/api`, and `apps/web`. It combines real PostgreSQL project, issue, deadline, dependency, and team workload data with structured AI reasoning to rank tasks and recommend priority levels and suggested actions—while never silently mutating user data or reassigning work without explicit human confirmation.

## Key Changes

- **Python FastAPI AI Service (`services/ai`)**:
  - `app/schemas/prioritize.py`: Validated Pydantic input/output contracts weighing severity, current priority, deadline / overdue status, dependency & blocking count, affected user count, project importance (`CRITICAL`, `HIGH`, `STANDARD`), blocked state, and developer open workload.
  - `app/services/prioritizer.py`: Multi-factor heuristic + LLM prioritization service enforcing `requiresReview = True`, rejecting unverified issue IDs from LLM responses, and keeping developer assignments advisory (`suggestedAssignee` + `suggestedAction`).
  - `app/routes/prioritize.py` (`POST /api/v1/ai/prioritize`) & `tests/test_prioritize.py`.
- **Express AI Gateway (`apps/api/src/modules/ai/`)**:
  - `POST /api/v1/workspaces/:workspaceId/ai/prioritize`: Guarded by RBAC (`ACCESS_WORKSPACE`), extracts workspace-authorized open issues, detects cross-issue key references & blocked labels, scores project importance from deadlines/overdue exposure, and returns enriched recommendations with telemetry.
- **Frontend UI (`apps/web`)**:
  - **Assistant Prioritisation Queue** (`apps/web/src/features/assistant/components/prioritization-panel.tsx`) integrated via `SegmentedTabs` inside `/assistant`.
  - **Issue Detail Prioritisation Advisor** (`apps/web/src/features/issues/components/issue-prioritization-card.tsx`) integrated into `/issues/[id]`, allowing optional affected-user count & dependency keys with an explicit **Confirm & Apply** button before calling `PATCH /issues/:issueId`.
- **Tests**:
  - `services/ai/tests/test_prioritize.py` & `apps/api/tests/prioritization.test.ts` verifying ranking logic, zero silent DB mutations, LLM ID filtering, and workspace isolation.
