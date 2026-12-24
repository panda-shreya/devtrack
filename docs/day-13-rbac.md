# Day 13 — Role-Based Access Control (RBAC)

## Overview

Day 13 adds backend-enforced **Role-Based Access Control (RBAC)** across all workspace-scoped routes in `apps/api`. Every request resolves the actor's real `WorkspaceRole` (`ADMIN | MANAGER | DEVELOPER`) from `WorkspaceMember` on the server—never trusting client headers or payloads.

## Permission Matrix (`PERMISSION_POLICIES`)

| Capability                                     | `ADMIN` | `MANAGER`  |      `DEVELOPER`       | Enforcement Point                                             |
| :--------------------------------------------- | :-----: | :--------: | :--------------------: | :------------------------------------------------------------ |
| Access workspace projects & issues (`GET`)     |   Yes   |    Yes     |          Yes           | `authorize(ACCESS_WORKSPACE)`                                 |
| Create, update, archive projects               |   Yes   |    Yes     |       No (`403`)       | `authorize(CREATE_PROJECT / UPDATE_PROJECT / DELETE_PROJECT)` |
| Create unassigned or self-assigned issues      |   Yes   |    Yes     |          Yes           | `authorize(CREATE_ISSUE)`                                     |
| Assign issues to other members                 |   Yes   |    Yes     |       No (`403`)       | `IssueService.assertAssigneePermission`                       |
| Update any workspace issue                     |   Yes   |    Yes     | Reporter/Assignee only | `IssueService.updateIssue`                                    |
| Archive/delete issues                          |   Yes   |    Yes     |       No (`403`)       | `authorize(ARCHIVE_ISSUE)`                                    |
| Invite members, update roles, manage workspace |   Yes   | No (`403`) |       No (`403`)       | `authorize(INVITE_MEMBER / UPDATE_MEMBER_ROLE)`               |

## Request Pipeline Order

For every `/api/v1/workspaces/:workspaceId/...` route:

1. `requireAuth`: Verifies Bearer JWT signature & expiration -> populates `res.locals.actorId`.
2. `validateRequest({ params: workspaceParamsSchema })`: Ensures `:workspaceId` is a valid UUID before hitting the database.
3. `requireWorkspaceMember(resolver)`: Verifies workspace exists (`404`) and membership exists (`403 FORBIDDEN_NOT_WORKSPACE_MEMBER`) -> populates `res.locals.workspaceRole`.
4. `authorize(allowedRoles)`: Rejects insufficient roles (`403 FORBIDDEN_INSUFFICIENT_ROLE`).
5. Route schema validation + controller + service ownership/assignment guards.
