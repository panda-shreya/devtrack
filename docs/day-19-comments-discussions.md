# Day 19 — Comments & Discussions

## Overview

Day 19 implements Module 6 (**Comments and Collaboration**): PostgreSQL-backed issue discussions with strict author/moderator RBAC, issue-scoped tenant isolation, transactional activity logging, and an interactive discussion panel inside `/issues/[id]`.

## Key Changes

### Backend (`apps/api`)

- **`src/middleware/rbac.ts`**: Added `MODERATE_COMMENTS: ["ADMIN", "MANAGER"]` to `PERMISSION_POLICIES`.
- **`src/modules/comments/`**:
  - `validator.ts`: Zod validation for comment body (`1..5000` chars), `page`/`limit`/`sortOrder` pagination, and UUID or issue-key (`DEV-1`) route lookup via `issueRefParamsSchema`.
  - `repository.ts`: `PrismaCommentRepository` executing atomic `$transaction` writes for `Comment` + `Activity` (`COMMENT_ADDED`, `COMMENT_EDITED`, `COMMENT_DELETED`).
  - `service.ts`: Enforces workspace membership & issue scoping, blocks comments on archived issues, enforces author-only comment edits (`editedAt` timestamp stamped only on change), and allows deletions only by the comment author or workspace `ADMIN` / `MANAGER`.
  - `controller.ts` & `routes.ts`: Exposes `GET`, `POST`, `PATCH /:commentId`, and `DELETE /:commentId` under `/api/v1/workspaces/:workspaceId/issues/:issueId/comments`.
- **`src/app.ts`**: Mounted `createCommentRouter` and added `commentRepository` option to `CreateAppOptions`.

### Frontend (`apps/web`)

- **`src/lib/types.ts`, `src/lib/schemas.ts`, `src/lib/api/comments.api.ts`**: Added `CommentDto`, `commentBodySchema`, and typed Axios endpoints.
- **`src/features/issues/components/issue-comments-panel.tsx`**: Built paginated comment thread with sort direction toggle (`Oldest first` / `Newest first`), author avatar & `(edited)` timestamp metadata, `Ctrl/Cmd+Enter` submission, author-only inline edit, two-step delete confirmation for authors/moderators, and automatic invalidation of `issue-comments` + `issue-activities`.
- **`src/features/issues/components/issue-detail-view.tsx`**: Replaced the Day 19 placeholder with `<IssueCommentsPanel />`.

### Tests (`apps/api` & `apps/web`)

- **`apps/api/tests/comments.test.ts`**: Verified comment CRUD, issue-key resolution, pagination, author-only editing, moderator/author deletion RBAC, activity logging, cross-workspace denial (`403`), cross-issue scoping (`404`), and archived-issue comment locks (`400`).
- **`apps/web/tests/routes.test.mjs`**: Added `comments.api.ts` and `issue-comments-panel.tsx` to `REQUIRED_FILES`.
