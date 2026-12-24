# Day 41 — Cloud Deployment Architecture & Runbook

## 1. Topology

| Service                 | Target Platform           | Artifact / Root                                        | Health Probe        |
| :---------------------- | :------------------------ | :----------------------------------------------------- | :------------------ |
| PostgreSQL (`pgvector`) | Neon / Supabase / RDS     | `infra/postgres/init.sql`                              | `SELECT 1`          |
| Redis                   | Upstash / Redis Cloud     | Managed `rediss://` URL                                | `PING`              |
| Object Storage          | Cloudflare R2 / AWS S3    | Bucket (`devtrack-prod-attachments`)                   | Signed S3 URLs      |
| FastAPI AI Service      | Render / Railway / Fly.io | `services/ai/Dockerfile`                               | `GET /health`       |
| Express API + Socket.IO | Render / Railway / Fly.io | `apps/api/Dockerfile`                                  | `GET /health/ready` |
| BullMQ Worker           | Render / Railway / Fly.io | `apps/api/Dockerfile` (`node apps/api/dist/worker.js`) | Process check       |
| Next.js Frontend        | Vercel                    | `apps/web` (`apps/web/vercel.json`)                    | `GET /api/health`   |

Infrastructure manifests provided:

- [`infra/deployment/render.yaml`](../infra/deployment/render.yaml) — Render Blueprint for API, Worker, and AI services.
- [`apps/web/vercel.json`](../apps/web/vercel.json) — Vercel framework & security header config.
- [`infra/deployment/.env.production.example`](../infra/deployment/.env.production.example) — required production environment variables.
- [`infra/deployment/verify-deployment.mjs`](../infra/deployment/verify-deployment.mjs) — live post-deployment smoke verifier.

## 2. Step-by-Step Deployment Sequence

1. **Provision Managed PostgreSQL + `pgvector`:**
   - Enable extension once: `CREATE EXTENSION IF NOT EXISTS vector;`
2. **Provision Managed Redis (`rediss://...`) & S3/R2 Bucket:**
   - Copy credentials into secret manager (`DATABASE_URL`, `REDIS_URL`, `S3_*`).
3. **Deploy FastAPI AI (`services/ai/Dockerfile`):**
   - Set `ENVIRONMENT=production`, `DATABASE_URL`, `AI_SERVICE_SECRET`, `LLM_API_KEY`.
   - Verify `https://<ai-host>/health` returns HTTP `200`.
4. **Deploy Express API & BullMQ Worker (`apps/api/Dockerfile`):**
   - Set `NODE_ENV=production`, `CORS_ORIGIN=https://<vercel-domain>`, `COOKIE_SAME_SITE=none`, `COOKIE_SECURE=true`, `AI_SERVICE_URL=https://<ai-host>`, secrets, and `ATTACHMENT_STORAGE_DRIVER=s3`.
   - Pre-deploy runs `./apps/api/node_modules/.bin/prisma migrate deploy --schema=apps/api/prisma/schema.prisma`.
   - Verify `https://<api-host>/health/ready` returns `{"status":"ready","checks":{"postgres":"ok","redis":"ok"}}`.
5. **Deploy Next.js Frontend on Vercel (`apps/web`):**
   - Set build & runtime env vars:
     - `NEXT_PUBLIC_API_URL=https://<api-host>/api/v1`
     - `NEXT_PUBLIC_SOCKET_URL=https://<api-host>`
     - `NEXT_PUBLIC_APP_URL=https://<vercel-domain>`
   - Re-check `CORS_ORIGIN` on Express matches the exact `https://<vercel-domain>` origin (including preview/custom domains if needed).
6. **Run Automated Deployment Smoke Verification:**
   ```bash
   WEB_URL=https://<vercel-domain> \
   API_URL=https://<api-host> \
   AI_URL=https://<ai-host> \
   node infra/deployment/verify-deployment.mjs
   ```
