# Day 36 — Backend Automated Test Suite

## Overview

Day 36 audits and strengthens backend unit, integration, security, tenant-isolation, RBAC, and rate-limiting automated test coverage under `apps/api/tests/`.

## Test Suites Added

- **`apps/api/tests/security-isolation.test.ts`**:
  - Exercises cross-workspace isolation across `/dashboard`, `/analytics`, `/dora`, `/activities`, `/projects/:id/overview`, `/jobs`, and `/ai/prioritize` (verifying HTTP `403 FORBIDDEN_NOT_WORKSPACE_MEMBER`).
  - Verifies client-supplied role spoofing headers (`x-workspace-role: ADMIN`) and body payloads (`role: "ADMIN"`) are ignored in favor of backend RBAC (`403 FORBIDDEN_INSUFFICIENT_ROLE`).
  - Verifies unauthenticated and forged JWT bearer tokens fail closed (`401 UNAUTHORIZED`).
- **`apps/api/tests/performance-rate-limit.test.ts`**:
  - Enforces bounded pagination validation (`limit > 100` and `page < 1` rejected with `400 VALIDATION_ERROR`).
  - Verifies standardized HTTP `429 RATE_LIMIT_EXCEEDED` envelope and `Cache-Control: no-store` on `/api/v1/auth` routes.
