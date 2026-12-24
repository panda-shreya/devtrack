# Day 21 — Notifications

## Overview

Day 21 completes **Week 3 (Module 8: Notifications)** by adding transactional notification triggers across issues, comments, invitations, and approaching deadlines, user/workspace notification endpoints, and an interactive notification dropdown in the TopNav shell.

## Key Changes

### Backend (`apps/api`)

- **`src/modules/notifications/`**:
  - `validator.ts`: Zod schemas for notification queries (`workspaceId`, `page`, `limit`, `unreadOnly`), `notificationId` read toggles, `markAllRead`, and `withinHours` deadline scans.
  - `repository.ts` & `service.ts`: Strict ownership scoping (`userId === actorId`) + workspace membership verification (`verifyMembership`), paginated queries returning `items` + `unreadCount`, read/read-all mutations, and an idempotent 24h-deduplicated `scanUpcomingDeadlines(workspaceId, withinHours)` sweep.
  - `routes.ts` & `app.ts`: Mounted `/api/v1/notifications` (`GET /`, `PATCH /:notificationId/read`, `POST /read-all`) for cross-workspace alerts (such as workspace invitations before acceptance) and `/api/v1/workspaces/:workspaceId/notifications` (`GET /`, `PATCH /:notificationId/read`, `POST /read-all`, `POST /scan-deadlines`).
- **Transactional Event Triggers**:
  - `modules/issues/repository.ts`: Emits `ISSUE_ASSIGNED` (skipping self-assignment) and `ISSUE_STATUS_CHANGED` (notifying reporter/assignee excluding actor).
  - `modules/comments/repository.ts`: Emits `COMMENT_ADDED` to issue reporter/assignee excluding commenter.
  - `modules/workspaces/repository.ts`: Emits `WORKSPACE_INVITATION` when inviting an already-registered DevTrack email.

### Frontend (`apps/web`)

- **`src/lib/types.ts` & `src/lib/api/notifications.api.ts`**: Added `NotificationDto`, `NotificationsListDto`, and typed Axios endpoints.
- **`src/components/ui/icon-circle-button.tsx`**: Added optional `badgeCount` indicator pill and `ariaExpanded` attribute.
- **`src/components/layout/notification-dropdown.tsx`**: Built interactive dropdown with unread counter badge, `All` / `Unread` filter pill, `Mark all`, `Check now` 48h deadline check, click-to-mark-read + route navigation, and type-specific icons.
- **`src/components/layout/top-nav.tsx` & `workspace-shell.tsx`**: Replaced the placeholder notifications modal with `<NotificationDropdown />`.

### Tests

- **`apps/api/tests/notifications.test.ts`**: Verified assignment, status transition, comment, invitation, and idempotent deadline notifications, cross-user isolation (`404`), cross-workspace denial (`403`), and read/read-all state updates.
- **`apps/web/tests/routes.test.mjs`**: Added `notification-dropdown.tsx` and `notifications.api.ts` to `REQUIRED_FILES`.
