import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "@jest/globals";
import { API_ERROR_CODES } from "@devtrack/shared";
import express from "express";
import request from "supertest";
import { createApp } from "../src/app.js";
import { requireAuth } from "../src/middleware/auth.js";
import { authorize, PERMISSION_POLICIES, requireWorkspaceMember } from "../src/middleware/rbac.js";
import { validateRequest } from "../src/middleware/validate.js";
import { workspaceParamsSchema } from "../src/utils/validation-schemas.js";
import {
  bearerFor,
  InMemoryDevTrackStore,
  InMemoryIssueRepository,
  InMemoryProjectRepository,
  InMemoryWorkspaceMembershipResolver,
} from "./helpers/in-memory-repositories.js";

describe("Role-Based Access Control (RBAC: ADMIN, MANAGER, DEVELOPER)", () => {
  const workspaceId = randomUUID();
  const adminId = randomUUID();
  const managerId = randomUUID();
  const devAId = randomUUID();
  const devBId = randomUUID();
  const outsiderId = randomUUID();

  let store: InMemoryDevTrackStore;
  let app: ReturnType<typeof createApp>;
  let projectId: string;

  beforeEach(async () => {
    store = new InMemoryDevTrackStore();
    store.seedWorkspace(workspaceId, [
      { userId: adminId, role: "ADMIN" },
      { userId: managerId, role: "MANAGER" },
      { userId: devAId, role: "DEVELOPER" },
      { userId: devBId, role: "DEVELOPER" },
    ]);

    const membershipResolver = new InMemoryWorkspaceMembershipResolver(store);

    app = createApp({
      membershipResolver,
      projectRepository: new InMemoryProjectRepository(store),
      issueRepository: new InMemoryIssueRepository(store),
      registerExtraRoutes: (apiRouter) => {
        const adminOnlyRouter = express.Router({ mergeParams: true });
        adminOnlyRouter.use(
          requireAuth,
          validateRequest({ params: workspaceParamsSchema }),
          requireWorkspaceMember(membershipResolver),
        );
        adminOnlyRouter.post(
          "/invite",
          authorize(PERMISSION_POLICIES.INVITE_MEMBER),
          (_req, res) => {
            res.status(200).json({ success: true, data: { action: "invited" } });
          },
        );
        adminOnlyRouter.patch(
          "/role",
          authorize(PERMISSION_POLICIES.UPDATE_MEMBER_ROLE),
          (_req, res) => {
            res.status(200).json({ success: true, data: { action: "role-updated" } });
          },
        );
        apiRouter.use("/workspaces/:workspaceId/rbac-admin", adminOnlyRouter);
      },
    });

    const projectRes = await request(app)
      .post(`/api/v1/workspaces/${workspaceId}/projects`)
      .set("Authorization", bearerFor(adminId))
      .send({ name: "Core Platform", key: "CORE" });

    projectId = projectRes.body.data.id;
  });

  it("allows all workspace members to access workspace resources while blocking outsiders", async () => {
    for (const memberId of [adminId, managerId, devAId]) {
      const projects = await request(app)
        .get(`/api/v1/workspaces/${workspaceId}/projects`)
        .set("Authorization", bearerFor(memberId));
      expect(projects.status).toBe(200);

      const issues = await request(app)
        .get(`/api/v1/workspaces/${workspaceId}/issues`)
        .set("Authorization", bearerFor(memberId));
      expect(issues.status).toBe(200);
    }

    const outsiderRes = await request(app)
      .get(`/api/v1/workspaces/${workspaceId}/projects`)
      .set("Authorization", bearerFor(outsiderId));
    expect(outsiderRes.status).toBe(403);
    expect(outsiderRes.body.error.code).toBe(API_ERROR_CODES.FORBIDDEN_NOT_WORKSPACE_MEMBER);
  });

  it("allows ADMIN and MANAGER to create, update, and archive projects while denying DEVELOPER (even with spoofed role headers)", async () => {
    const devCreate = await request(app)
      .post(`/api/v1/workspaces/${workspaceId}/projects`)
      .set("Authorization", bearerFor(devAId))
      .set("X-Workspace-Role", "ADMIN")
      .set("X-Role", "ADMIN")
      .send({ name: "Unauthorized Project", key: "UNAUTH", role: "ADMIN" });

    expect(devCreate.status).toBe(403);
    expect(devCreate.body.error.code).toBe(API_ERROR_CODES.FORBIDDEN_INSUFFICIENT_ROLE);

    const devUpdate = await request(app)
      .patch(`/api/v1/workspaces/${workspaceId}/projects/${projectId}`)
      .set("Authorization", bearerFor(devAId))
      .send({ name: "Hacked Name" });
    expect(devUpdate.status).toBe(403);

    const devArchive = await request(app)
      .delete(`/api/v1/workspaces/${workspaceId}/projects/${projectId}`)
      .set("Authorization", bearerFor(devAId));
    expect(devArchive.status).toBe(403);

    const managerCreate = await request(app)
      .post(`/api/v1/workspaces/${workspaceId}/projects`)
      .set("Authorization", bearerFor(managerId))
      .send({ name: "Analytics Engine", key: "ANL" });
    expect(managerCreate.status).toBe(201);

    const managerUpdate = await request(app)
      .patch(`/api/v1/workspaces/${workspaceId}/projects/${managerCreate.body.data.id}`)
      .set("Authorization", bearerFor(managerId))
      .send({ name: "Analytics Engine v2" });
    expect(managerUpdate.status).toBe(200);

    const managerArchive = await request(app)
      .delete(`/api/v1/workspaces/${workspaceId}/projects/${managerCreate.body.data.id}`)
      .set("Authorization", bearerFor(managerId));
    expect(managerArchive.status).toBe(200);
    expect(managerArchive.body.data.status).toBe("ARCHIVED");
  });

  it("enforces RBAC for issue assignment, developer ownership, and issue archiving", async () => {
    // DEVELOPER cannot assign issues to other users on create
    const devAssignOther = await request(app)
      .post(`/api/v1/workspaces/${workspaceId}/issues`)
      .set("Authorization", bearerFor(devAId))
      .send({
        projectId,
        title: "Assign to someone else",
        assigneeId: devBId,
      });
    expect(devAssignOther.status).toBe(403);
    expect(devAssignOther.body.error.code).toBe(API_ERROR_CODES.FORBIDDEN_INSUFFICIENT_ROLE);

    // DEVELOPER can create an unassigned issue or self-assign
    const devSelfIssue = await request(app)
      .post(`/api/v1/workspaces/${workspaceId}/issues`)
      .set("Authorization", bearerFor(devAId))
      .send({
        projectId,
        title: "Dev A own task",
        assigneeId: devAId,
      });
    expect(devSelfIssue.status).toBe(201);
    const devAIssueId = devSelfIssue.body.data.id as string;

    // Another DEVELOPER cannot edit or archive Dev A's issue
    const devBUpdate = await request(app)
      .patch(`/api/v1/workspaces/${workspaceId}/issues/${devAIssueId}`)
      .set("Authorization", bearerFor(devBId))
      .send({ status: "IN_PROGRESS" });
    expect(devBUpdate.status).toBe(403);

    const devADelete = await request(app)
      .delete(`/api/v1/workspaces/${workspaceId}/issues/${devAIssueId}`)
      .set("Authorization", bearerFor(devAId));
    expect(devADelete.status).toBe(403);

    // DEVELOPER cannot reassign their own issue to another member
    const devReassign = await request(app)
      .patch(`/api/v1/workspaces/${workspaceId}/issues/${devAIssueId}`)
      .set("Authorization", bearerFor(devAId))
      .send({ assigneeId: devBId });
    expect(devReassign.status).toBe(403);

    // MANAGER can assign and update any issue, and Dev B can update once assigned
    const managerAssign = await request(app)
      .patch(`/api/v1/workspaces/${workspaceId}/issues/${devAIssueId}`)
      .set("Authorization", bearerFor(managerId))
      .send({ assigneeId: devBId, status: "TODO" });
    expect(managerAssign.status).toBe(200);
    expect(managerAssign.body.data.assigneeId).toBe(devBId);

    const devBAllowedUpdate = await request(app)
      .patch(`/api/v1/workspaces/${workspaceId}/issues/${devAIssueId}`)
      .set("Authorization", bearerFor(devBId))
      .send({ status: "IN_PROGRESS" });
    expect(devBAllowedUpdate.status).toBe(200);

    const managerArchive = await request(app)
      .delete(`/api/v1/workspaces/${workspaceId}/issues/${devAIssueId}`)
      .set("Authorization", bearerFor(managerId));
    expect(managerArchive.status).toBe(200);
    expect(managerArchive.body.data.archivedAt).not.toBeNull();
  });

  it("restricts member invitations and role updates strictly to ADMIN", async () => {
    for (const nonAdminId of [managerId, devAId]) {
      const inviteRes = await request(app)
        .post(`/api/v1/workspaces/${workspaceId}/rbac-admin/invite`)
        .set("Authorization", bearerFor(nonAdminId))
        .send({});
      expect(inviteRes.status).toBe(403);
      expect(inviteRes.body.error.code).toBe(API_ERROR_CODES.FORBIDDEN_INSUFFICIENT_ROLE);

      const roleRes = await request(app)
        .patch(`/api/v1/workspaces/${workspaceId}/rbac-admin/role`)
        .set("Authorization", bearerFor(nonAdminId))
        .send({});
      expect(roleRes.status).toBe(403);
      expect(roleRes.body.error.code).toBe(API_ERROR_CODES.FORBIDDEN_INSUFFICIENT_ROLE);
    }

    const adminInvite = await request(app)
      .post(`/api/v1/workspaces/${workspaceId}/rbac-admin/invite`)
      .set("Authorization", bearerFor(adminId))
      .send({});
    expect(adminInvite.status).toBe(200);

    const adminRoleUpdate = await request(app)
      .patch(`/api/v1/workspaces/${workspaceId}/rbac-admin/role`)
      .set("Authorization", bearerFor(adminId))
      .send({});
    expect(adminRoleUpdate.status).toBe(200);
  });
});
