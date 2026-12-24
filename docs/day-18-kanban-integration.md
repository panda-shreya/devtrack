# Day 18 — Full Kanban Board Integration

## Overview

Day 18 connects the interactive `@dnd-kit` Kanban board on `/projects` to the PostgreSQL-backed Express Issues API (`apps/api`), replacing the static Week 1 prototype array (`INITIAL_KANBAN_ISSUES`) with live workspace data, fractional card ordering, optimistic drag-and-drop persistence, RBAC-aware rollback recovery, and live task creation.

## Key Changes

### Frontend (`apps/web`)

- **`src/lib/api/issues.api.ts`**: Extended `ListIssuesParams.sortBy` with `"position"` so the Kanban board fetches columns sorted deterministically by PostgreSQL `position ASC`.
- **`src/features/kanban/kanban-position.ts`**: Implemented `computeDropPosition(orderedColumnIssues, movingIssueId, targetIndex)` using fractional midpoint math (`1000` base step, `first / 2`, `(prev + next) / 2`, `last + 1000`) so column reorders persist in a single `PATCH` without rewriting sibling rows.
- **`src/features/kanban/board-utils.ts` & `types.ts`**: Added `KANBAN_COLUMNS` (`BACKLOG`, `TODO`, `IN_PROGRESS`, `IN_REVIEW`, `DONE`) and `mapIssueDtoToKanbanIssue(dto)` to transform live `IssueDto` responses into board cards with overdue detection, assignee avatars, and priority/category badges.
- **`src/features/kanban/components/quick-task-modal.tsx`**: Refactored `QuickTaskModal` to submit real `POST /api/v1/workspaces/:workspaceId/issues` mutations via TanStack Query (`createIssue`) with project selection, type/status/priority/severity controls, RBAC-scoped assignee selection, and labels parsing.
- **`src/features/kanban/components/kanban-board-view.tsx` & `kanban-list-view.tsx`**:
  - Connected `useQuery(["issues", workspaceId, "board", projectFilter])` with loading skeletons, retry error states, and empty states.
  - Added project filter, assignee filter (`All assignees`, `Unassigned`, workspace members), priority dropdown, search input, and Board/List view switching.
  - Implemented `@dnd-kit` drag snapshot diffing (`dragOriginRef`) + `useMutation` optimistic React Query cache updates, `onError` snapshot rollback with a dismissible error banner (e.g., `403 FORBIDDEN_INSUFFICIENT_ROLE`), and `onSettled` query invalidation across `issues` and `projects`.
- **`src/features/projects/components/projects-workspace-view.tsx`**: Passed workspace context, active project list, and `boardProjectId` selector (`Board` / `Showing Board` toggle per project card) into `KanbanBoardView`.
- **`tests/kanban.test.mjs`**: Added unit tests covering empty column drops, top-of-column halving, negative/zero boundary offset, bottom-of-column appends, and midpoint calculations.

### Backend Verification (`apps/api`)

- **`tests/issues.test.ts`**: Added integration coverage asserting `PATCH /api/v1/workspaces/:workspaceId/issues/:issueId` persists `status` + fractional `position`, `GET ...?sortBy=position&sortOrder=asc` preserves card order, and unauthorized `DEVELOPER` drag attempts fail with `403 FORBIDDEN_INSUFFICIENT_ROLE`.

## Verification Commands

```bash
pnpm --filter @devtrack/shared build
pnpm --filter @devtrack/api build
pnpm typecheck
pnpm lint
pnpm format:check
pnpm --filter @devtrack/web build
pnpm test
```
