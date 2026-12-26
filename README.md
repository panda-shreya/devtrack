# DevTrack

An AI-powered developer collaboration, issue tracking, and engineering delivery platform.

DevTrack combines structured project management, real-time Kanban collaboration, human-reviewed AI bug triage, semantic duplicate detection, workload analytics, and DORA deployment telemetry in one unified workspace.

---

## Product Showcase

### 1. Landing & Interactive 3D Product Constellation

Explore DevTrack's core workflows directly from the landing page using an interactive 3D constellation and capability inspector before opening the workspace sandbox or signing in.

![DevTrack Landing Hero and 3D Product Constellation](docs/screenshots/01-landing-hero.png)

### 2. Executive Delivery Overview

Track open, completed, and overdue issues alongside Delivery Velocity trends, AI Delivery Health scores, and a Team Activity Heatmap.

![DevTrack Executive Overview Dashboard](docs/screenshots/02-demo-overview.png)

### 3. Kanban Board

Manage issues across **Backlog**, **To do**, **In Progress**, **Review**, and **Completed** with drag-and-drop transitions, quick issue creation, search, and priority filters.

![DevTrack Kanban Board](docs/screenshots/03-demo-kanban.png)

### 4. AI Bug Triage & Duplicate Detection

Convert unstructured bug reports into structured issue drafts with suggested category, priority, severity, reproduction steps, and semantic duplicate alerts, requiring explicit human approval before saving.

![DevTrack AI Bug Triage and Duplicate Detection](docs/screenshots/04-demo-ai-triage.png)

### 5. Engineering Analytics & Workload Distribution

Monitor issue completion trends and spot workload imbalances across engineers automatically.

![DevTrack Engineering Analytics and Workload Distribution](docs/screenshots/05-demo-analytics.png)

### 6. DORA Metrics Telemetry

Track **Deployment Frequency**, **Lead Time for Changes**, **Change Failure Rate**, and **Failed Deployment Recovery Time** from real deployment events.

![DevTrack DORA Metrics Telemetry](docs/screenshots/06-demo-dora.png)

---

## Key Features

- **Workspaces & RBAC:** Multi-tenant workspaces with `ADMIN`, `MANAGER`, and `DEVELOPER` role enforcement, JWT access tokens, and HTTP-only refresh cookies.
- **Projects & Issues:** Issue tracking, comments, activity history, S3-compatible attachments, and notifications.
- **Real-Time & Async Jobs:** Socket.IO live workspace updates, Redis caching, and BullMQ background queues.
- **AI Microservice:** FastAPI service integrating Gemini for structured bug triage, categorization, discussion summaries, project Q&A, and `pgvector` duplicate detection.

---

## Tech Stack

- **Frontend:** Next.js (App Router), React, TypeScript, Tailwind CSS, TanStack Query, `@dnd-kit`, Recharts, Socket.IO Client
- **Backend:** Node.js, Express, TypeScript, Prisma ORM, PostgreSQL 16 (`pgvector`), Redis, BullMQ, Socket.IO
- **AI Service:** Python, FastAPI, Pydantic, Google Gemini API

---

## Project Structure

```text
devtrack/
├── apps/
│   ├── web/         # Next.js frontend
│   └── api/         # Express API, Prisma schema & BullMQ worker
├── services/
│   └── ai/          # Python FastAPI AI service
├── packages/
│   └── shared/      # Shared schemas and TypeScript types
└── docker-compose.yml
```

---

## Quick Start

### Docker Compose

```bash
cp .env.example .env
docker compose up --build
```

### Local Development

```bash
pnpm install
cp .env.example .env

# Start Postgres & Redis and apply migrations
docker compose up -d postgres redis
pnpm --filter @devtrack/api db:migrate:deploy

# Start services in separate terminals
pnpm dev:api
pnpm --filter @devtrack/api worker:dev
pnpm dev:web
```

Start the Python AI service:

```bash
cd services/ai
python -m venv .venv
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

---

## Tests & Checks

```bash
pnpm lint
pnpm typecheck
pnpm --filter @devtrack/api test
pnpm --filter @devtrack/web test
pytest
```
