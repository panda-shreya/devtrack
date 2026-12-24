# Day 29 — Redis Fundamentals and Caching

## Overview

Day 29 introduces a fail-open **Cache-Aside** Redis layer (`ioredis`) across DevTrack's Express backend to cache workspace dashboard statistics, project lists/details/overviews, workspace labels, and AI project snapshots with explicit TTL expiries and write-through invalidation.

## Key Changes

- **Redis Client & Cache Abstraction (`apps/api`)**:
  - `src/config/redis.ts`: Configured lazy-connect `ioredis` client (`enableOfflineQueue: false`, `connectTimeout: 3000`) and added `disconnectRedis()` to graceful shutdown in `src/server.ts`.
  - `src/utils/cache.ts`: Implemented `CacheStore` with `RedisCacheStore` (using non-blocking cursor `SCAN` + `DEL` in `delByPrefix`, never `KEYS *`), `InMemoryCacheStore` (deterministic TTL clock for unit/integration tests), and `NoopCacheStore`.
  - `src/utils/cache-keys.ts`: Canonical key naming (`dashboard:workspace_<id>`, `projects:workspace_<id>:<queryHash>`, `project:workspace_<id>:<projectId>`, `project_overview:...`, `labels:...`, `ai_context:...`) and `invalidateWorkspaceDataCache(...)`.
- **Cached Endpoints & Mutation Invalidation**:
  - `src/modules/workspaces/dashboard.ts`: Added `GET /api/v1/workspaces/:workspaceId/dashboard` returning workspace summary stats (`totalProjects`, `openIssues`, `overdueIssues`, `projectSummaries`, `upcomingDeadlines`) with `60s` TTL and `X-Cache: HIT | MISS` response headers.
  - `src/modules/projects/service.ts` & `controller.ts`: Cached `listProjects` (`45s`), `getProjectById` (`60s`), and `getProjectOverview` (`60s`), invalidating workspace caches on create/update/archive/restore and member changes.
  - `src/modules/issues/service.ts` & `controller.ts`: Cached workspace labels (`120s`) and invalidated workspace/project caches whenever issues are created, updated, archived, or restored.
  - `src/modules/ai/service.ts`: Cached grounded AI snapshot builds (`45s`) per workspace/project scope.
- **Tests**:
  - `tests/cache.test.ts`: Verified `RedisCacheStore` `SCAN` prefix deletion, fail-open behavior during simulated Redis downtime, deterministic TTL expiration, `X-Cache` HIT/MISS headers on `/dashboard` and `/projects`, immediate invalidation on issue writes, and tenant isolation.
