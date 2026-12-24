# DevTrack

**AI-Powered Developer Collaboration & Engineering Delivery Platform**

DevTrack combines multi-tenant issue tracking, real-time Kanban sprint execution, grounded AI bug triage and semantic duplicate detection, workload analytics, and DORA delivery telemetry inside an understated dark workspace designed for software teams.

---

## Core Capabilities

- **Public Showcase & No-Login Sandbox (`/` & `/demo`):** Interactive 3D Product Constellation (`SpatialPipeline3D`), 4-pillar workspace stack, and a 5-tab interactive demo workspace (`Overview`, `Kanban Board`, `AI Triage`, `Analytics`, `DORA Metrics`) accessible before registration.
- **Multi-Tenant Workspaces & RBAC:** Workspaces with email invitations, role switching (`ADMIN`, `MANAGER`, `DEVELOPER`), backend-enforced authorization guards, and PostgreSQL composite foreign keys (`[id, workspaceId]`).
- **Authentication & Session Security:** `bcryptjs` password hashing, short-lived JWT access tokens kept in memory on the frontend, and HTTP-only refresh tokens with token-family reuse revocation.
- **Projects & Issue Tracking:** Project creation/archiving, issue filtering/searching/sorting/pagination, comments, file attachments (signed URLs on local disk or S3-compatible buckets), notifications, and audit activity timelines.
- **Real-Time Kanban & Background Jobs:** Drag-and-drop workflow boards (`BACKLOG` → `TODO` → `IN_PROGRESS` → `IN_REVIEW` → `DONE`) with fractional drop positioning, optimistic rollback, BullMQ async workers (`ai-analysis`, `embeddings`, `summarization`, `notifications`, `weekly-summary`), Redis cache-aside invalidation, and workspace-verified Socket.IO rooms.
- **Grounded AI Microservice (FastAPI + `pgvector`):** Converts raw bug reports into structured drafts requiring human approval, categorizes across 9 engineering domains, detects cosine-similarity duplicates, summarizes issue discussions, answers project questions strictly from authorized data, and suggests priority rankings.
- **Project Analytics & Real DORA Metrics:** Overdue risk alerts, developer workload imbalance detection, completion trends, composite project health scoring, and true DORA telemetry (`Deployment Frequency`, `Lead Time for Changes`, `Change Failure Rate`, `MTTR`) backed by immutable `DeploymentEvent` logs and HMAC-SHA256 GitHub Actions webhooks.

---

## System Architecture

```mermaid
flowchart LR
    Web["Next.js 15 App<br/>(apps/web · Port 3000)"]
    Api["Express 5 REST + Socket.IO<br/>(apps/api · Port 4000)"]
    Worker["BullMQ Background Worker<br/>(apps/api worker)"]
    Ai["FastAPI AI Microservice<br/>(services/ai · Port 8000)"]
    Pg["PostgreSQL 16 + pgvector<br/>(Port 5432)"]
    Redis["Redis 7<br/>(Cache & Queues · Port 6379)"]
    Storage["S3-Compatible Storage / Volume<br/>(Attachments)"]

    Web <-->|"HTTPS REST + Cookies + WebSocket"| Api
    Api <-->|"Prisma ORM"| Pg
    Api <-->|"Cache-Aside & Enqueue"| Redis
    Api -->|"Signed Uploads / Downloads"| Storage
    Api -->|"X-Service-Secret + Authorized Context"| Ai
    Worker <-->|"Consume Jobs & Retries"| Redis
    Worker -->|"Analyze / Summarize / Embed"| Ai
    Worker <-->|"Persist Embeddings & Notifications"| Pg
    Ai <-->|"Workspace-Scoped Cosine Search"| Pg
```

Detailed references:

- [Architecture Decisions & Security Boundaries](docs/architecture.md)
- [Database Design & ER Diagram](docs/database-design.md)
- [REST & AI API Documentation](docs/api-documentation.md)
- [Cloud Deployment Runbook](docs/day-41-deployment.md)
- [2–3 Minute Interview Demo Script](docs/day-42-portfolio-and-demo-script.md)

---

## Repository Structure

```text
devtrack/
├── apps/
│   ├── web/                # Next.js 15 App Router UI, Playwright E2E, Vercel config
│   └── api/                # Express 5 backend, Prisma schema/migrations, BullMQ workers, Jest suite
├── services/
│   └── ai/                 # Python FastAPI microservice, Pydantic schemas, pytest suite
├── packages/
│   └── shared/             # Shared TypeScript types, role/status enums, error codes
├── infra/
│   ├── postgres/           # pgvector initialization SQL
│   └── deployment/         # Production env template, Render blueprint, smoke verifier
├── .github/workflows/      # ci.yml (CI + Docker E2E) and deploy.yml (GHCR CD)
├── docs/                   # Day-by-day architecture, schema, API, and portfolio docs
├── docker-compose.yml      # Full local containerized stack
└── docker-compose.prod.yml # Production container stack expecting managed DB/Redis/S3
```

---

## Quick Start

### Option A — Full Docker Compose Stack (Recommended)

Prerequisites: **Docker Desktop**.

```bash
cp .env.example .env
docker compose up -d --build --wait
```

Verify running services:

- Frontend UI & Interactive Demo: `http://localhost:3000` (`/demo` requires no login)
- Express API Liveness & Dependency Readiness: `http://localhost:4000/health` and `http://localhost:4000/health/ready`
- FastAPI AI Microservice Health: `http://localhost:8000/health`

Run automated deployment smoke checks against the live containers:

```bash
WEB_URL=http://localhost:3000 API_URL=http://localhost:4000 AI_URL=http://127.0.0.1:8000 node infra/deployment/verify-deployment.mjs
```

### Option B — Local Monorepo Development

Prerequisites: **Node.js `>= 22`**, **pnpm `>= 9`**, **Python `>= 3.11`**, **Docker** (for Postgres + Redis).

```bash
cp .env.example .env
pnpm install
docker compose up -d postgres redis
pnpm --filter @devtrack/shared build
pnpm --filter @devtrack/api db:generate
pnpm --filter @devtrack/api db:migrate:deploy
pnpm --filter @devtrack/api db:seed
```

Start each service in separate terminals:

```bash
pnpm dev:api
pnpm --filter @devtrack/api worker:dev
pnpm dev:web
```

And for `services/ai`:

```bash
cd services/ai
pip install -e ".[dev]"
uvicorn app.main:app --reload --port 8000
```

---

## Environment Configuration

Development defaults live in [`.env.example`](.env.example). Production secrets, TLS connection strings (`?sslmode=require`, `rediss://`), cross-origin HTTPS cookie flags (`COOKIE_SAME_SITE=none`, `COOKIE_SECURE=true`), and S3 storage variables are documented in [`infra/deployment/.env.production.example`](infra/deployment/.env.production.example).

Startup validation in [`apps/api/src/config/env.ts`](apps/api/src/config/env.ts) and [`services/ai/app/config.py`](services/ai/app/config.py) fails fast if required secrets are missing or left as development placeholders under `production`.

---

## Automated Verification Suite

```bash
pnpm format:check
pnpm lint
pnpm typecheck
pnpm --filter @devtrack/api test        # 20 Jest suites (72 unit/integration tests)
pnpm --filter @devtrack/web test        # Next.js route, schema, and utility tests
pytest                                  # 29 FastAPI pytest specs (inside services/ai)
pnpm --filter @devtrack/web test:e2e    # Full-stack Playwright E2E flow
```

---

## Production Deployment Summary

1. Provision managed **PostgreSQL 16 + `pgvector`**, managed **Redis**, and **S3-compatible object storage**.
2. Deploy `services/ai` (`services/ai/Dockerfile`) and `apps/api` + `worker` (`apps/api/Dockerfile`) via [`infra/deployment/render.yaml`](infra/deployment/render.yaml) or `docker-compose.prod.yml`.
3. Deploy `apps/web` to **Vercel** (`apps/web/vercel.json`) with `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SOCKET_URL`, and `NEXT_PUBLIC_APP_URL`.
4. Confirm `CORS_ORIGIN`, `COOKIE_SAME_SITE=none`, `COOKIE_SECURE=true`, and verify with [`infra/deployment/verify-deployment.mjs`](infra/deployment/verify-deployment.mjs).

Full instructions: [Cloud Deployment Runbook](docs/day-41-deployment.md).
