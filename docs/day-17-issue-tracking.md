# Day 17 — Complete Issue Tracking APIs & Issue Detail Integration

## Overview

Day 17 completes **Module 4: Issue Tracking** across `apps/api` and `apps/web`, adding issue key resolution, relational `IssueLabel` synchronization, label filtering, archive restoration, issue activity retrieval, and connecting `/issues/[id]` to live API endpoints.

## Backend Additions (`/api/v1/workspaces/:workspaceId/issues`)

| Method | Path                   | RBAC Policy                          | Purpose                                                  | Status |
| :----- | :--------------------- | :----------------------------------- | :------------------------------------------------------- | :----- |
| `GET`  | `/labels`              | `ACCESS_WORKSPACE`                   | List all workspace issue labels                          | `200`  |
| `GET`  | `/:issueId`            | `ACCESS_WORKSPACE`                   | Fetch issue by UUID **or** normalized key (e.g. `DEV-1`) | `200`  |
| `GET`  | `/:issueId/activities` | `ACCESS_WORKSPACE`                   | Fetch chronological audit activity feed for issue        | `200`  |
| `POST` | `/:issueId/restore`    | `ARCHIVE_ISSUE` (`ADMIN`, `MANAGER`) | Restore soft-archived issue and record `ISSUE_RESTORED`  | `200`  |

- `POST /` & `PATCH /:issueId` now accept optional `labels?: string[]` (up to 10 normalized unique lowercase labels), atomically upserted in `issue_labels` and synced in `issue_label_assignments`.
- `GET /` supports filtering by `label`, `assigneeId`, `projectId`, `status`, `priority`, `severity`, `type`, `includeArchived`, `search`, `sortBy`, and `sortOrder`.

## Frontend Integration (`apps/web`)

- `CreateIssueModal`: Workspace member assignee selector (scoped by RBAC permissions) and comma-separated labels input.
- `IssuesListView`: Filterable by project, status, priority, assignee, label, and archived state with real `#label` chips and assignee avatars.
- `IssueDetailView` (`/issues/[id]`): Connects `/issues/DEV-1` directly to PostgreSQL via TanStack Query—supporting inline title/description editing, property updates (`status`, `priority`, `severity`, `type`, `assigneeId`, `dueDate`), label add/remove, archive/restore, and live Activity History timeline.
