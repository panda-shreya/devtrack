# Day 37 — Frontend Testing, Playwright E2E & Bug Fixing

## Overview

Day 37 adds automated frontend schema/logic tests, a full-stack Playwright E2E test suite, and targeted UI bug fixes in `apps/web`.

## Key Changes

- **Bug Fixes Uncovered by Testing & E2E**:
  - `apps/web/src/features/dashboard/components/project-progress-card.tsx`: Fixed `0 / 0` division producing `NaN%` in the Project Portfolio progress bar when an active project has zero issues yet.
  - `apps/web/src/features/projects/components/create-project-modal.tsx`: Guarded modal reset effect with `wasOpenRef` so `resetMutation` identity changes from TanStack Query re-renders never wipe typed input mid-interaction.
  - `services/ai/app/services/prioritizer.py`: Fixed `self._settings.llm_configured` property reference when `mode="auto"`.
- **Frontend Validation & Snapshot Unit Tests (`apps/web/tests/validation-and-dashboard.test.ts`)**:
  - Verifies Zod form validation schemas (`registerFormSchema`, `loginFormSchema`, `createWorkspaceFormSchema`, `createProjectFormSchema`, `createIssueApiSchema`, `commentBodySchema`) and `buildDashboardSnapshotFromApi` zero-issue/overdue safety.
- **Playwright End-to-End Suite (`apps/web/playwright.config.ts`, `apps/web/e2e/devtrack.spec.ts`)**:
  - Covers user registration, workspace creation, project creation, AI issue draft review & creation, persisted issue status updates, comment creation, Kanban state reflection, Analytics & DORA deployment logging, and cross-user RBAC `403` permission denial.
