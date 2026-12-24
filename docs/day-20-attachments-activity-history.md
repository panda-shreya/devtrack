# Day 20 — Attachments & Activity History

## Overview

Day 20 implements **Module 7: Attachments** (PostgreSQL metadata + S3-compatible/local object storage with signed download URLs and MIME/size validation) and **Workspace Activity History** (unified `activities` feed + human-readable event descriptions across issue timelines and the `/dashboard` ledger).

## Key Changes

### Backend (`apps/api`)

- **`src/utils/object-storage.ts` & `src/config/env.ts`**: Added an `ObjectStorageProvider` abstraction with `S3ObjectStorageProvider` (MinIO / AWS S3 presigned URLs via `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner`) and `LocalObjectStorageProvider` (disk-isolated storage + HMAC-SHA256 expiring signed download tokens with `timingSafeEqual` verification).
- **`src/middleware/error-handler.ts` & `rbac.ts`**: Added `MANAGE_ATTACHMENTS: ["ADMIN", "MANAGER"]` and mapped `MulterError` size overflows to clean `413 VALIDATION_ERROR` responses.
- **`src/modules/attachments/`**:
  - `validator.ts`: Enforces `10 MB` cap, non-empty payload, sanitized filename, and strict MIME-to-extension allowlist (`.png`, `.jpg`, `.jpeg`, `.webp`, `.gif`, `.pdf`, `.txt`, `.log`, `.md`, `.json`, `.csv`, `.zip`; excludes `.svg` to prevent stored XSS).
  - `repository.ts` & `service.ts`: Atomic `$transaction` writes for `Attachment` + `Activity` (`ATTACHMENT_UPLOADED`, `ATTACHMENT_DELETED`), orphan blob cleanup if DB fails, expiring signed download URLs, and uploader/moderator deletion RBAC.
  - `routes.ts`: Exposes `/api/v1/workspaces/:workspaceId/issues/:issueId/attachments` (`GET`, `POST`, `GET /:id/download-url`, `GET /:id/content`, `DELETE /:id`) and `/api/v1/attachments/signed/:attachmentId`.
- **`src/modules/activities/` & `src/modules/issues/repository.ts`**: Added `GET /api/v1/workspaces/:workspaceId/activities` (`page`, `limit`, optional `projectId`) and enriched `ISSUE_UPDATED` metadata with `fromPriority`/`toPriority`.

### Frontend (`apps/web`)

- **`src/lib/api-client.ts`**: Removed default `application/json` header automatically for `FormData` multipart uploads and exported `resolveBackendUrl` for local signed downloads.
- **`src/lib/api/attachments.api.ts`, `activities.api.ts`, `src/lib/format-activity.ts`**: Added client file validation, upload/signed-download/delete APIs, workspace activity client, and shared human-readable activity formatter.
- **`src/features/issues/components/issue-attachments-panel.tsx` & `issue-detail-view.tsx`**: Added drag-and-drop/browse attachment panel with signed downloads and two-step deletion, plus formatted issue activity timelines.
- **`src/features/dashboard/components/dashboard-view.tsx` & `build-dashboard-snapshot.ts`**: Connected the Dashboard Activity Ledger (`ActivityFeedCard`) to real PostgreSQL workspace activities.

### Tests

- **`apps/api/tests/attachments.test.ts`**: Verified multipart upload, filename sanitization, signed download verification & expiry/tampering checks, SVG/MIME/empty/>10MB validation, deletion RBAC, archived-issue upload lock, and `projectId`-filtered workspace activity feed.
- **`apps/web/tests/routes.test.mjs`**: Registered Day 20 frontend files in `REQUIRED_FILES`.
