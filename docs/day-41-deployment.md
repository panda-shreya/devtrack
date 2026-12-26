# Day 41 — 100% Free Cloud Deployment Runbook (Zero Credit Card Required)

## 1. Free-Tier Topology (Full Feature Parity)

| Service                                 | Free Provider (No Card)                                             | Artifact / Config                                     | Health Probe        |
| :-------------------------------------- | :------------------------------------------------------------------ | :---------------------------------------------------- | :------------------ |
| PostgreSQL (`pgvector`)                 | Neon Free                                                           | Direct URL (`?sslmode=require`)                       | `SELECT 1`          |
| Redis                                   | Upstash Free                                                        | TLS `rediss://` URL                                   | `PING`              |
| Object Storage (S3)                     | Supabase Storage (S3 API)                                           | Private bucket + S3 Access Keys                       | Signed S3 URLs      |
| LLM & Embeddings                        | Google AI Studio (`gemini-3.5-flash-lite` + `gemini-embedding-001`) | Free API key (`LLM_API_KEY`)                          | Structured JSON     |
| FastAPI AI Service                      | Render Free Web Service                                             | `services/ai/Dockerfile`                              | `GET /health`       |
| Express API + Socket.IO + BullMQ Worker | Render Free Web Service                                             | `apps/api/Dockerfile` + `ENABLE_EMBEDDED_WORKER=true` | `GET /health/ready` |
| Next.js Frontend                        | Vercel Hobby (Free)                                                 | `apps/web` (`apps/web/vercel.json`)                   | `GET /api/health`   |

Infrastructure manifests provided:

- [`infra/deployment/render.yaml`](../infra/deployment/render.yaml) — Free-tier Render Blueprint running `devtrack-ai` and `devtrack-api` (with automatic `prisma migrate deploy` + embedded BullMQ workers via `ENABLE_EMBEDDED_WORKER=true`).
- [`apps/web/vercel.json`](../apps/web/vercel.json) — Vercel framework & security header config.
- [`infra/deployment/.env.production.example`](../infra/deployment/.env.production.example) — production environment variables reference.
- [`infra/deployment/verify-deployment.mjs`](../infra/deployment/verify-deployment.mjs) — automated post-deployment smoke verifier.

## 2. Step-by-Step Deployment Sequence

1. **Managed PostgreSQL + `pgvector` (Neon — already applied):**
   - Use the direct connection URL without `-pooler` (`?sslmode=require`).
2. **Managed Redis (Upstash — already verified):**
   - Use your `rediss://default:<password>@<host>:6379` TLS URL.
3. **Free S3-Compatible Storage (Supabase Storage — No Card Required):**
   - Create a free Supabase project, create a private bucket named `devtrack-attachments`, and generate **S3 Access Keys** under **Project Settings → Storage**.
   - Record `S3_ENDPOINT=https://<project-ref>.storage.supabase.co/storage/v1/s3`, `S3_REGION=<project-region>`, `S3_BUCKET=devtrack-attachments`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, and `ATTACHMENT_STORAGE_DRIVER=s3`.
4. **Free LLM API Key (Google AI Studio):**
   - Create a free API key at `https://aistudio.google.com/apikey` (`LLM_PROVIDER=gemini`, `LLM_MODEL=gemini-3.5-flash-lite`, `EMBEDDING_MODEL=gemini-embedding-001`).
5. **Deploy Backend & AI on Render Free (`infra/deployment/render.yaml`):**
   - Push to GitHub, connect Render Blueprint, deploy `devtrack-ai` first to copy its URL (`https://<ai-service>.onrender.com`), then finish `devtrack-api` env vars with `ENABLE_EMBEDDED_WORKER=true`.
   - Verify `https://<api-host>/health/ready` returns `{"status":"ready","checks":{"postgres":"ok","redis":"ok"}}`.
6. **Deploy Frontend on Vercel Hobby:**
   - Import repo with Root Directory `apps/web` and Build Command `cd ../.. && pnpm --filter @devtrack/shared build && pnpm --filter @devtrack/web build`.
   - Set `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SOCKET_URL`, and `NEXT_PUBLIC_APP_URL`.
7. **Sync `CORS_ORIGIN` & Run Automated Smoke Verification:**
   - Set `CORS_ORIGIN=https://<vercel-domain>` on `devtrack-api` (`COOKIE_SAME_SITE=none`, `COOKIE_SECURE=true`).
   - Run `WEB_URL=https://<vercel-domain> API_URL=https://<api-host> AI_URL=https://<ai-host> node infra/deployment/verify-deployment.mjs`.
