# Day 33 — DORA Engineering Delivery Metrics

## Overview

Day 33 implements DevTrack's four **DORA (DevOps Research and Assessment)** engineering delivery metrics backed strictly by real `DeploymentEvent` records in PostgreSQL rather than issue completion timestamps. Teams can record deployment and recovery events manually or ingest automated CI/CD events via HMAC-SHA256 signed GitHub Actions webhooks.

## Key Changes

- **Shared Contracts (`packages/shared`)**:
  - Exported `DEPLOYMENT_STATUSES` (`SUCCESS`, `FAILED`, `ROLLED_BACK`), `DEPLOYMENT_SOURCES` (`MANUAL`, `GITHUB_ACTIONS`), and `DEPLOYMENT_ENVIRONMENTS` (`production`, `staging`, `preview`).
- **Backend DORA Module (`apps/api/src/modules/dora/`)**:
  - `repository.ts`: `PrismaDoraRepository` querying and writing `DeploymentEvent` records scoped via `[projectId, workspaceId]` composite keys and logging `DEPLOYMENT_RECORDED` / `DEPLOYMENT_RECOVERED` activities.
  - `service.ts`: Computes the four DORA metrics and classifies each into Accelerate tiers (`ELITE`, `HIGH`, `MEDIUM`, `LOW`, `INSUFFICIENT_DATA`):
    1. **Deployment Frequency**: Total deployments, daily/weekly rate (`deploymentsPerDay`, `deploymentsPerWeek`).
    2. **Lead Time for Changes**: Average & median minutes/hours from `commitTimestamp` to `deployedAt` across deployments with commit timestamps.
    3. **Change Failure Rate**: Percentage of `FAILED` + `ROLLED_BACK` deployments over total deployments.
    4. **Failed Deployment Recovery Time (MTTR)**: Average & median recovery duration from explicit `recoveredAt` timestamps (or subsequent `SUCCESS` deployments on the same `(projectId, environment)`), plus unresolved incident count.
  - `routes.ts` & `app.ts`:
    - `GET /api/v1/workspaces/:workspaceId/dora` (Redis cached with `X-Cache` + mutation invalidation)
    - `POST /api/v1/workspaces/:workspaceId/dora/deployments` (manual deployment entry)
    - `PATCH /api/v1/workspaces/:workspaceId/dora/deployments/:deploymentId/recover` (explicit failure recovery recording)
    - `POST /api/v1/workspaces/:workspaceId/dora/webhooks/github` (HMAC-SHA256 `X-Hub-Signature-256` authenticated GitHub Actions webhook ingestion mounted prior to workspace JWT middleware)
- **Frontend DORA Dashboard (`apps/web/src/features/dora/`)**:
  - Integrated into `/analytics` alongside **Project Analytics** via `SegmentedTabs`.
  - Added `DoraDashboardView`, `DoraTrendsChart`, `RecordDeploymentModal` (React Hook Form + Zod), and `GitHubActionsPanel` (copyable workflow step).
- **Tests**:
  - `apps/api/tests/dora.test.ts`: Verifies `INSUFFICIENT_DATA` guard when only `DONE` issues exist, accurate DORA metric calculations & timestamp validation, Redis cache hit/miss invalidation on recovery, HMAC-SHA256 webhook verification, and cross-workspace isolation.
