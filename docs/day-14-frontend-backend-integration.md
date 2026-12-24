# Day 14 — Frontend & Backend Integration (Week 2 Milestone)

## Overview

Day 14 completes the **Week 2 Milestone** by connecting the Next.js frontend (`apps/web`) to the Express + Prisma REST API (`apps/api`) with Axios, automatic JWT refresh-token retry, TanStack Query server state, React Hook Form + Zod validation, workspace creation/switching, and real loading/error/empty/redirect states.

## Backend Addition (`apps/api`)

Added workspace bootstrap endpoints under `/api/v1/workspaces` (protected by `requireAuth`):

- `GET /api/v1/workspaces`: Lists workspaces the authenticated user belongs to with their verified `WorkspaceRole` and member count.
- `POST /api/v1/workspaces`: Atomically creates a workspace (with unique slug generation/collision detection), adds the creator as `ADMIN`, and records a `WORKSPACE_CREATED` activity entry.

## Frontend Integration (`apps/web`)

- **Axios Client (`src/lib/api-client.ts`):**
  - Attaches in-memory Bearer access token (`getAccessToken()`) on every request (`withCredentials: true`).
  - Intercepts `401` responses (outside `/auth/login`, `/auth/register`, `/auth/refresh`), coalesces concurrent `POST /auth/refresh` calls into one `inFlightRefresh` promise using the `HttpOnly` refresh cookie, and retries failed requests automatically.
- **Session & Auth Redirects (`src/providers/app-providers.tsx`, `src/components/layout/workspace-shell.tsx`):**
  - Silently attempts session restoration via `performTokenRefresh()` on boot so page reloads stay signed in without storing tokens in `localStorage`.
  - Protected routes under `(workspace)/*` render a skeleton while restoring, redirect unauthenticated users to `/login`, and guide new users with zero workspaces through creating their first workspace.
- **Connected Pages:**
  - `/login` & `/register`: Validated React Hook Form + Zod screens with password toggle, inline errors, API error alerts, loading spinners, and `/dashboard` redirect.
  - `/dashboard`: Aggregates real project & issue queries into live KPIs, distribution, deadlines, project progress, and activity views.
  - `/projects`: Real project listing, search filtering, role-gated `+ New project` modal (`ADMIN`/`MANAGER`), and error/empty/loading states.
  - `/issues`: Server-backed search, project/status/priority filters, sorting, pagination, and `+ New issue` modal backed by real workspace projects.
