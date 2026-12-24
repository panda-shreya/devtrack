# Day 10 — Prisma Schema, Initial Migration & Seed Script

## Goals Completed

1. Installed `prisma@^6.16.0`, `@prisma/client@^6.16.0`, and `bcryptjs@^3.0.3` in `apps/api`.
2. Authored the complete normalized 15-entity + `IssueLabelOnIssue` Prisma schema (`apps/api/prisma/schema.prisma`) using UUID PKs, snake_case table/column mapping, composite tenant-isolation foreign keys, and query-driven indexes.
3. Validated the schema (`prisma validate`), generated `@prisma/client` (`prisma generate`), and created the initial SQL migration (`apps/api/prisma/migrations/20261209000000_init_schema/migration.sql`) enabling `pgvector` and the HNSW cosine index.
4. Created lazy Prisma singleton (`apps/api/src/config/prisma.ts`) with graceful disconnect inside `apps/api/src/server.ts`.
5. Built an idempotent seed script (`apps/api/prisma/seed.ts`) and schema contract test suite (`apps/api/tests/schema.test.ts`).
6. Documented the ER diagram, composite constraints, and index strategy in `docs/database-design.md`.
