# Day 16 — Complete Project Management Module

## Overview

Day 16 completes **Module 3: Project Management**, adding live project overview statistics, archived project restoration, project manager (`leadId`) assignment from workspace members, dedicated `ProjectMember` management (`MANAGER | MEMBER`), and frontend management modals.

## New Backend Endpoints (`/api/v1/workspaces/:workspaceId/projects`)

| Method   | Path                                   | RBAC Policy                           | Purpose                                                                            | Status   |
| :------- | :------------------------------------- | :------------------------------------ | :--------------------------------------------------------------------------------- | :------- |
| `GET`    | `/:projectId/overview`                 | `ACCESS_WORKSPACE`                    | Fetch project details, issue completion/overdue/status/priority stats, and members | `200`    |
| `POST`   | `/:projectId/restore`                  | `UPDATE_PROJECT` (`ADMIN`, `MANAGER`) | Restore archived project (`status = ACTIVE`, `archivedAt = null`)                  | `200`    |
| `GET`    | `/:projectId/members`                  | `ACCESS_WORKSPACE`                    | List assigned project members with user & workspace role metadata                  | `200`    |
| `POST`   | `/:projectId/members`                  | `UPDATE_PROJECT` (`ADMIN`, `MANAGER`) | Assign workspace member to project (blocks cross-workspace IDs)                    | `201`    |
| `PATCH`  | `/:projectId/members/:projectMemberId` | `UPDATE_PROJECT` (`ADMIN`, `MANAGER`) | Update project member role (`MANAGER                                               | MEMBER`) | `200` |
| `DELETE` | `/:projectId/members/:projectMemberId` | `UPDATE_PROJECT` (`ADMIN`, `MANAGER`) | Remove member from project                                                         | `200`    |

## Frontend Updates (`apps/web`)

- `CreateProjectModal`: Includes live Workspace Member lead selection (`Project Manager`).
- `ProjectManagementModal` (`src/features/projects/components/project-management-modal.tsx`): Displays live project issue statistics (`totalIssues`, `openIssues`, `completedIssues`, `overdueIssues`, `completionRate`), full metadata edit form, Archive/Restore toggle, and Project Member assignment/role controls.
- `ProjectsWorkspaceView` & `buildDashboardSnapshotFromApi`: Surfaces real `leadName`, `memberCount`, `issueCount`, status filtering, and archived project visibility while keeping `/dashboard` synchronized via TanStack Query.
