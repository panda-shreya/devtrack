# Day 1 — Monorepo Scaffold, Shared Contracts & Local Infrastructure

## Goals Completed

1. Initialized the `pnpm` workspace monorepo (`apps/*`, `packages/*`) with strict TypeScript settings (`tsconfig.base.json`).
2. Configured ESLint (flat config with `no-explicit-any` and `consistent-type-imports`) and Prettier.
3. Created `@devtrack/shared` with core role/status/priority constants, error codes, and health/API response contracts.
4. Created `docker-compose.yml` for:
   - PostgreSQL 16 with `pgvector` (`infra/postgres/init.sql`)
   - Redis 7 with AOF persistence
   - MinIO S3-compatible object storage + automatic bucket initialization (`devtrack-attachments`)
5. Implemented `/health` endpoints and automated tests for:
   - `apps/api` (Express + Jest + Supertest)
   - `services/ai` (FastAPI + Pytest)
