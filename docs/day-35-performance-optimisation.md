# Day 35 — Performance & Backend Optimisation

## Overview

Day 35 optimizes PostgreSQL query plans, aggregation overhead, unbounded result sets, and HTTP cache/rate-limit guardrails across `apps/api`.

## Key Changes

- **Composite Database Indexes (`apps/api/prisma/schema.prisma`, `migrations/20261221000000_day35_perf_indexes`)**:
  - `projects`: `@@index([workspaceId, archivedAt, updatedAt])` for non-archived workspace project listings.
  - `issues`: `@@index([workspaceId, projectId, archivedAt, status])` for Kanban/project boards and `@@index([workspaceId, archivedAt, updatedAt(sort: Desc)])` for default paginated issue lists.
  - `activities`: `@@index([workspaceId, projectId, createdAt])` and `@@index([workspaceId, issueId, createdAt])` for scoped timeline scans.
  - `deployment_events`: `@@index([workspaceId, deployedAt])` for workspace-wide DORA window aggregations.
- **SQL Aggregation & Query Optimization (`apps/api/src/modules/projects/repository.ts`, `issues/repository.ts`)**:
  - Replaced full-row `issue.findMany` in `PrismaProjectRepository.getOverview` with parallel PostgreSQL `issue.groupBy` (`status`, `priority`) and `issue.count` (overdue), reducing DB-to-Node transfer from $O(N)$ issues to $O(1)$ aggregate buckets.
  - Bounded `PrismaIssueRepository.listActivities` to the latest `100` timeline entries (`take: 100`).
- **HTTP Cache & Rate-Limit Hardening (`apps/api/src/app.ts`)**:
  - Enforced `Cache-Control: no-store` on `/api/v1/auth` routes so access/refresh credentials are never cached by intermediaries.
- **`EXPLAIN (ANALYZE, BUFFERS)` Verification on PostgreSQL**:
  - Applied `20261221000000_day35_perf_indexes` via `prisma migrate deploy`, confirmed all 23 indexes across `projects`, `issues`, `activities`, and `deployment_events`, and verified index-backed `GroupAggregate` execution (`0.198 ms`).
