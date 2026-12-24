# Day 38 — Containerization & Docker Compose Stack

## 1. Understand

On Day 38, DevTrack is packaged as independently runnable, non-root Docker containers orchestrated via `docker-compose.yml` so the entire system (`postgres`, `redis`, `migrate`, `ai`, `api`, `worker`, `web`, and optional `s3`) starts with one command.

## 2. Files Created & Updated

- [`.dockerignore`](../.dockerignore) & [`services/ai/.dockerignore`](../services/ai/.dockerignore) — excludes `node_modules`, `.venv`, `.next`, `.git`, test outputs, and secrets from Docker build contexts.
- [`apps/web/next.config.ts`](../apps/web/next.config.ts) — enabled `output: "standalone"` with monorepo `outputFileTracingRoot`.
- [`apps/web/Dockerfile`](../apps/web/Dockerfile) — multi-stage `node:22-alpine` build copying `@devtrack/shared` + `.next/standalone`, running as non-root user `nextjs` with `/api/health` probe.
- [`apps/api/Dockerfile`](../apps/api/Dockerfile) — multi-stage `node:22-alpine` build with `prisma generate`, compiled `dist/server.js` and `dist/worker.js`, non-root user `nodejs`, `.storage` mount directory, and `/health` probe.
- [`services/ai/Dockerfile`](../services/ai/Dockerfile) — `python:3.12-slim` image running `uvicorn app.main:app` as non-root `appuser` with Python `urllib` healthcheck.
- [`services/ai/app/config.py`](../services/ai/app/config.py) — guarded monorepo `.env` parent traversal when running inside `/app/app/config.py`.
- [`docker-compose.yml`](../docker-compose.yml) — wires PostgreSQL (`pgvector`), Redis, one-shot `migrate`, FastAPI `ai`, Express `api`, BullMQ `worker`, Next.js `web`, and optional `--profile s3` (`chrislusf/seaweedfs`).

## 3. Commands & Verification

```bash
docker compose config --quiet
docker compose up -d --build --wait
docker compose ps
pnpm --filter @devtrack/web test:e2e
```
