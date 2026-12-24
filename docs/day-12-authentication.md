# Day 12 — JWT Authentication, Refresh-Token Rotation & Protected Routes

## Overview

Day 12 implements production-grade **session & identity authentication** under `/api/v1/auth` and protects all workspace-scoped APIs (`projects`, `issues`, `auth/me`, `auth/logout-all`) using signed Bearer JWT access tokens and `HttpOnly` rotating refresh token sessions.

## Endpoints Implemented (`/api/v1/auth`)

| Method | Path          | Protection        | Purpose                                                                                                  | Status |
| :----- | :------------ | :---------------- | :------------------------------------------------------------------------------------------------------- | :----- |
| `POST` | `/register`   | Auth Rate Limiter | Create user with `bcryptjs` hash (`passwordHash`), issue JWT access token, set `HttpOnly` refresh cookie | `201`  |
| `POST` | `/login`      | Auth Rate Limiter | Constant-time credential verification, issue access token + fresh refresh token family                   | `200`  |
| `POST` | `/refresh`    | Auth Rate Limiter | Rotate refresh token cookie atomically; detect revoked-token replay and invalidate entire family         | `200`  |
| `POST` | `/logout`     | Public            | Revoke current refresh token family in PostgreSQL and clear cookie                                       | `200`  |
| `POST` | `/logout-all` | `requireAuth`     | Revoke all active refresh token sessions for the authenticated user                                      | `200`  |
| `GET`  | `/me`         | `requireAuth`     | Return sanitized `PublicUserRecord` profile for the authenticated JWT subject                            | `200`  |

## Security Architecture

- **Password Storage:** Passwords require at least 8 characters with uppercase, lowercase, and numeric characters (`Zod`) and are hashed with `bcryptjs` (12 rounds outside tests; 4 rounds in `NODE_ENV=test`).
- **No Plaintext Refresh Tokens:** Clients receive a 48-byte cryptographically random opaque token inside an `HttpOnly`, `SameSite=Lax`, `Path=/api/v1/auth` cookie (`Secure` in production). PostgreSQL stores only its SHA-256 hex digest (`RefreshToken.tokenHash`).
- **Refresh-Token Rotation & Reuse Detection:** Every `/refresh` call marks the old `RefreshToken` row `revokedAt = now` and inserts a replacement inside the same `familyId` in a Prisma transaction. Presenting an already-revoked token triggers full-family revocation (`revokeRefreshTokenFamily`) and `401 TOKEN_EXPIRED`.
- **Protected Routes (`requireAuth`):** Replaced Day 11's temporary `X-Actor-Id` header with verified `Authorization: Bearer <jwt>` verification, distinguishing expired JWTs (`TOKEN_EXPIRED`) from malformed/missing tokens (`UNAUTHORIZED`).
- **Dedicated Auth Rate Limiting:** Configured separately from general API traffic via `AUTH_RATE_LIMIT_WINDOW_MS` (default `900000`) and `AUTH_RATE_LIMIT_MAX_REQUESTS` (default `20`).
