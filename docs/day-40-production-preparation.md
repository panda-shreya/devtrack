# Day 40 — Production Deployment Preparation

## 1. Understand

Before deploying DevTrack to cloud infrastructure, production and development configurations must be cleanly separated, cookies and CORS must support cross-origin HTTPS setups, database migrations must run safely before API boot, and readiness probes must verify PostgreSQL and Redis connectivity.

## 2. Production Hardening Implemented

- **Environment Guardrails ([`apps/api/src/config/env.ts`](../apps/api/src/config/env.ts)):**
  - Rejects `replace_with_*` and `devtrack_local_only_*` placeholder secrets in `NODE_ENV=production`.
  - Requires `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY`, and `S3_SECRET_KEY` when `ATTACHMENT_STORAGE_DRIVER=s3`.
  - Adds `TRUST_PROXY`, `COOKIE_SAME_SITE`, `COOKIE_SECURE`, and `COOKIE_DOMAIN`, preventing `COOKIE_SAME_SITE=none` when `COOKIE_SECURE=false`.
- **Cross-Origin HTTPS Refresh Cookies ([`apps/api/src/modules/auth/controller.ts`](../apps/api/src/modules/auth/controller.ts)):**
  - Defaults refresh cookies to `sameSite: "none"` and `secure: true` in production so frontend deployments (e.g. Vercel) can refresh sessions against a separate API origin over HTTPS.
- **Prisma Pool Safety ([`apps/api/src/config/prisma.ts`](../apps/api/src/config/prisma.ts)):**
  - Caches the `PrismaClient` singleton across production and development.
- **Dependency Readiness Probe ([`apps/api/src/modules/health/controller.ts`](../apps/api/src/modules/health/controller.ts), [`apps/api/src/app.ts`](../apps/api/src/app.ts)):**
  - Added `GET /health/ready` verifying `SELECT 1` against PostgreSQL and `PING` against Redis (`200 ready` vs `503 degraded`), alongside fast `GET /health` liveness.
- **Production Templates & Compose Overlay:**
  - [`infra/deployment/.env.production.example`](../infra/deployment/.env.production.example) — complete environment template for Managed PostgreSQL (`?sslmode=require`), Managed Redis (`rediss://`), S3 storage, CORS, HTTPS cookies, and Next.js build variables.
  - [`docker-compose.prod.yml`](../docker-compose.prod.yml) — production Compose definition wired to external managed PostgreSQL/Redis/S3 with Prisma `migrate deploy` gating API and worker startup.
