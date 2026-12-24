# DevTrack System Architecture

## 1. Architectural Decisions

### 1.1 Three Independently Deployable Services

DevTrack separates responsibilities into three runtimes:

1. **`apps/web` (Next.js 15 App Router):** UI, Kanban interactions (`dnd-kit`), Recharts visualizations, TanStack Query caching, and unauthenticated public landing/sandbox showcase (`/`, `/demo`).
2. **`apps/api` (Express 5 + Prisma + BullMQ + Socket.IO):** Security boundary and system of record. Owns authentication, RBAC, PostgreSQL writes, Redis cache invalidation, BullMQ enqueue/worker orchestration, signed attachment downloads, and Socket.IO broadcasts.
3. **`services/ai` (Python + FastAPI + Pydantic):** Isolated AI intelligence service. Validates structured LLM/heuristic outputs, computes `768`-dimensional issue embeddings, and performs workspace-scoped `pgvector` cosine searches.

**Why isolate AI in Python instead of calling LLMs directly from Express or Next.js?**

- Keeps LLM API keys strictly server-side behind `X-Service-Secret`.
- Isolates Python/ML dependencies from Node.js API latency and event-loop load.
- Prevents the AI layer from acting as an unauthenticated client: Express validates workspace membership and RBAC **before** sending authorized project data to FastAPI.

### 1.2 Security & Multi-Tenant Isolation

- **Memory-only JWT Access Tokens + HTTP-Only Refresh Cookies:** Short-lived (`15m`) JWTs stay in browser memory (`apps/web/src/lib/api-client.ts`). Long-lived (`7d`) refresh tokens live in `HttpOnly`, `SameSite` cookies hashed (`SHA-256`) inside `refresh_tokens`. Reusing a previously rotated token revokes the entire `familyId`.
- **Database-Enforced Isolation:** Tenant-owned tables include `workspaceId` in composite unique keys (`@@unique([id, workspaceId])`) so cross-workspace associations fail at the SQL constraint layer.
- **Socket.IO Authorization:** Handshakes validate JWT signatures, and `workspace:join` confirms `WorkspaceMember` persistence before calling `socket.join(workspaceRoom(id))`.

### 1.3 Caching, Queues & Real-Time Flow

- **Redis Cache-Aside:** Workspace dashboards and analytics use deterministic prefix keys (`dashboard:<workspaceId>:*`, `analytics:<workspaceId>:*`) invalidated across every mutation controller/service.
- **BullMQ Async Pipelines:** Embedding indexing, discussion summarization, notification fanout, and weekly project digests run asynchronously with retries, exponential backoff, job status lookups, and dead-letter logging.
- **Ground-Truth DORA Telemetry:** Deployment Frequency, Lead Time for Changes, Change Failure Rate, and MTTR derive strictly from `DeploymentEvent` rows (manual entries or HMAC-SHA256 verified GitHub Actions webhooks), never from Kanban issue completion timestamps.

## 2. Container & CI/CD Topology

- **Local Containers (`docker-compose.yml`):** `postgres` (`pgvector`), `redis`, `migrate` (one-shot Prisma `migrate deploy`), `ai`, `api`, `worker`, `web`, and optional `--profile s3` (`seaweedfs`).
- **GitHub Actions CI (`.github/workflows/ci.yml`):** Runs formatting, ESLint, TypeScript checks, Express Jest tests, Web unit tests, FastAPI `pytest`, production builds, and containerized Playwright E2E tests.
