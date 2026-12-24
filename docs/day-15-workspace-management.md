# Day 15 — Full Workspace Management

## Overview

Day 15 completes **Module 2: Workspace Management** across both backend (`apps/api`) and frontend (`apps/web`), adding workspace settings editing, member listing, RBAC role updates, member removal with last-admin protection, and email-bound invitation creation, revocation, and acceptance.

## API Endpoints (`/api/v1/workspaces`)

| Method   | Path                                      | Protection                     | Purpose                                               | Status |
| :------- | :---------------------------------------- | :----------------------------- | :---------------------------------------------------- | :----- |
| `GET`    | `/`                                       | `requireAuth`                  | List authenticated user's workspaces & roles          | `200`  |
| `POST`   | `/`                                       | `requireAuth`                  | Create workspace with creator as `ADMIN`              | `201`  |
| `POST`   | `/invitations/accept`                     | `requireAuth`                  | Accept hashed invitation token (verifies email match) | `200`  |
| `GET`    | `/:workspaceId`                           | `ACCESS_WORKSPACE`             | Fetch workspace details for verified member           | `200`  |
| `PATCH`  | `/:workspaceId`                           | `MANAGE_WORKSPACE` (`ADMIN`)   | Update workspace name / slug with uniqueness check    | `200`  |
| `GET`    | `/:workspaceId/members`                   | `ACCESS_WORKSPACE`             | List workspace members & roles                        | `200`  |
| `PATCH`  | `/:workspaceId/members/:memberId`         | `UPDATE_MEMBER_ROLE` (`ADMIN`) | Update member role (blocks demoting last `ADMIN`)     | `200`  |
| `DELETE` | `/:workspaceId/members/:memberId`         | `REMOVE_MEMBER` (`ADMIN`)      | Remove member (blocks removing last `ADMIN`)          | `200`  |
| `GET`    | `/:workspaceId/invitations`               | `INVITE_MEMBER` (`ADMIN`)      | List workspace invitations without leaking hashes     | `200`  |
| `POST`   | `/:workspaceId/invitations`               | `INVITE_MEMBER` (`ADMIN`)      | Create 7-day SHA-256 hashed invitation token          | `201`  |
| `DELETE` | `/:workspaceId/invitations/:invitationId` | `INVITE_MEMBER` (`ADMIN`)      | Revoke pending workspace invitation                   | `200`  |

## Frontend Features (`apps/web`)

- `/settings` now hosts **Workspace Settings & Team Management** (alongside the `Design System` tab) implemented in `src/features/workspaces/components/workspace-settings-view.tsx`.
- Admins can edit workspace name/slug, invite teammates (`ADMIN | MANAGER | DEVELOPER`), copy invitation tokens, revoke pending invites, update member roles, and remove members.
- `WorkspaceShell` onboarding allows newly registered users to either create a workspace or paste an invitation token directly.
