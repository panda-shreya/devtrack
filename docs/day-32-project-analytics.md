# Day 32 — Intelligent Project Analytics

## Overview

Day 32 adds database-driven engineering and project analytics across `apps/api` and `apps/web`, replacing the `/analytics` placeholder with live PostgreSQL aggregations, Redis-cached queries, and AI-grounded weekly delivery briefings.

## Key Changes

- **Backend Analytics Module (`apps/api/src/modules/analytics/`)**:
  - `repository.ts`: Queries non-archived `Project`, `Issue`, and `Activity` records scoped strictly by `workspaceId` (and optional `projectId`).
  - `service.ts`: Computes:
    1. **Overdue issue detection & upcoming deadlines**: Open issues past `dueDate` sorted by priority/days late, plus upcoming 14-day deadlines.
    2. **Workload distribution & imbalance detection**: Per-developer status breakdown (including `Unassigned`), load share percentage, and `BALANCED` / `ELEVATED` / `OVERLOADED` classification relative to workspace average.
    3. **Completion trends**: Created vs. completed issues bucketed across `7d`, `14d`, `30d`, and `90d` windows using `Issue.createdAt`, `ISSUE_STATUS_CHANGED -> DONE` activities, and completion fallback timestamps.
    4. **Project health scoring**: Transparent 0–100 score per project (`HEALTHY`, `AT_RISK`, `CRITICAL`, `COMPLETED`) factoring overdue exposure, blocked/urgent open items, remaining open scope, completion rate, and deadline proximity with factual `riskDrivers`.
    5. **Weekly activity**: 7-day breakdown of created issues, status transitions, comments, and event matrix.
    6. **AI weekly summaries**: `POST /api/v1/workspaces/:workspaceId/analytics/weekly-summary` combines verified PostgreSQL analytics metrics with `aiClient.askProjectAssistant` narrative and advisory recommendations.
  - `cache-keys.ts`: Added `analytics` cache key & prefix invalidation inside `invalidateWorkspaceDataCache`.
- **Frontend Analytics Dashboard (`apps/web/src/features/analytics/`)**:
  - Added `analytics.api.ts`, `AnalyticsView`, `CompletionTrendsCard`, `WorkloadDistributionCard`, `ProjectHealthCard`, `OverdueAndDeadlinesCard`, `WeeklyActivityCard`, and `WeeklySummaryCard`, wired to `/analytics` (`apps/web/src/app/(workspace)/analytics/page.tsx`).
- **Tests**:
  - `apps/api/tests/analytics.test.ts`: Verifies overdue filtering, workload imbalance detection, completion trend sums, project health scoring, Redis cache hit/miss invalidation, grounded AI weekly summary output, and cross-workspace isolation.
