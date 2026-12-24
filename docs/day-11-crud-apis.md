# Day 11 — Project & Issue CRUD REST APIs

## Overview

Day 11 introduces workspace-scoped REST CRUD endpoints for **Projects** and **Issues** inside `apps/api`, strictly organized into modular layers (`routes -> validators -> controllers -> services -> repositories -> Prisma`).

## Endpoints Implemented

All endpoints live under `/api/v1/workspaces/:workspaceId` and currently require the `X-Actor-Id` header (a validated User UUID, replaced transparently by Bearer JWT `res.locals.actorId` on Day 12) plus verified `WorkspaceMember` access.

### Projects (`/api/v1/workspaces/:workspaceId/projects`)

| Method   | Path          | Purpose                                                                                                         | Status |
| :------- | :------------ | :-------------------------------------------------------------------------------------------------------------- | :----- |
| `GET`    | `/`           | Paginated project list (`status`, `search`, `includeArchived`, `sortBy`, `sortOrder`)                           | `200`  |
| `POST`   | `/`           | Create project with uppercase key (`2–8` chars), optional lead membership check, and `PROJECT_CREATED` activity | `201`  |
| `GET`    | `/:projectId` | Fetch single project scoped to `:workspaceId` with issue count                                                  | `200`  |
| `PATCH`  | `/:projectId` | Update project metadata/status/deadline/lead with `PROJECT_UPDATED` activity                                    | `200`  |
| `DELETE` | `/:projectId` | Soft-archive project (`status = ARCHIVED`, `archivedAt` timestamp) and record `PROJECT_ARCHIVED`                | `200`  |

### Issues (`/api/v1/workspaces/:workspaceId/issues`)

| Method   | Path        | Purpose                                                                                                                                        | Status |
| :------- | :---------- | :--------------------------------------------------------------------------------------------------------------------------------------------- | :----- |
| `GET`    | `/`         | Paginated issue list (`projectId`, `status`, `priority`, `severity`, `type`, `assigneeId`, `search`, `includeArchived`, `sortBy`, `sortOrder`) | `200`  |
| `POST`   | `/`         | Create issue in active workspace project; atomically increments `Project.issueSequence` inside `$transaction` to generate `<KEY>-<NUMBER>`     | `201`  |
| `GET`    | `/:issueId` | Fetch single issue scoped to `:workspaceId`                                                                                                    | `200`  |
| `PATCH`  | `/:issueId` | Update issue fields/assignee/status and emit `ISSUE_STATUS_CHANGED` or `ISSUE_UPDATED` activity                                                | `200`  |
| `DELETE` | `/:issueId` | Soft-archive issue (`archivedAt` timestamp) and emit `ISSUE_ARCHIVED` activity                                                                 | `200`  |

## Engineering & Security Guarantees

- **Composite Workspace Isolation:** Every query and mutation scopes by `(id, workspaceId)`. Cross-workspace ID guesses return `404` without leaking existence across tenants.
- **Cross-Workspace Assignment Prevention:** Both `ProjectService` (`leadId`) and `IssueService` (`assigneeId`) verify target user membership in `:workspaceId` before writing.
- **Transactional Sequential Keys:** Issue numbers and keys (`DEV-1`, `DEV-2`) are generated inside a Prisma transaction by atomically incrementing `Project.issueSequence`, avoiding duplicate-key race conditions under concurrent creation.
- **Testability via Repository Interfaces:** `CreateAppOptions` accepts `projectRepository` and `issueRepository` overrides, allowing Supertest integration tests to exercise real Express routing, Zod validation, services, and centralized error handling deterministically with `InMemoryDevTrackStore`.
