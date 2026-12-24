import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "@jest/globals";
import { API_ERROR_CODES } from "@devtrack/shared";
import request from "supertest";
import { createApp } from "../src/app.js";
import {
  bearerFor,
  InMemoryDevTrackStore,
  InMemoryIssueRepository,
  InMemoryProjectRepository,
  InMemoryWorkspaceMembershipResolver,
} from "./helpers/in-memory-repositories.js";

describe("Projects CRUD API (/api/v1/workspaces/:workspaceId/projects)", () => {
  const workspaceA = randomUUID();
  const workspaceB = randomUUID();
  const aliceId = randomUUID();
  const bobId = randomUUID();
  const outsiderId = randomUUID();

  let store: InMemoryDevTrackStore;
  let app: ReturnType<typeof createApp>;

  beforeEach(() => {
    store = new InMemoryDevTrackStore();
    store.seedWorkspace(workspaceA, [aliceId, bobId]);
    store.seedWorkspace(workspaceB, [outsiderId]);

    app = createApp({
      membershipResolver: new InMemoryWorkspaceMembershipResolver(store),
      projectRepository: new InMemoryProjectRepository(store),
      issueRepository: new InMemoryIssueRepository(store),
    });
  });

  it("enforces actor identity and workspace membership isolation", async () => {
    const missingActor = await request(app).get(`/api/v1/workspaces/${workspaceA}/projects`);
    expect(missingActor.status).toBe(401);
    expect(missingActor.body.error.code).toBe(API_ERROR_CODES.UNAUTHORIZED);

    const invalidActor = await request(app)
      .get(`/api/v1/workspaces/${workspaceA}/projects`)
      .set("Authorization", "Bearer invalid.jwt.token");
    expect(invalidActor.status).toBe(401);
    expect(invalidActor.body.error.code).toBe(API_ERROR_CODES.UNAUTHORIZED);

    const nonMember = await request(app)
      .get(`/api/v1/workspaces/${workspaceA}/projects`)
      .set("Authorization", bearerFor(outsiderId));
    expect(nonMember.status).toBe(403);
    expect(nonMember.body.error.code).toBe(API_ERROR_CODES.FORBIDDEN_NOT_WORKSPACE_MEMBER);

    const unknownWorkspace = await request(app)
      .get(`/api/v1/workspaces/${randomUUID()}/projects`)
      .set("Authorization", bearerFor(aliceId));
    expect(unknownWorkspace.status).toBe(404);
  });

  it("creates, normalizes keys, blocks duplicates within workspace, and allows same key in another workspace", async () => {
    const created = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/projects`)
      .set("Authorization", bearerFor(aliceId))
      .send({
        name: "Core Platform",
        key: "core",
        description: "Authentication and workspace APIs",
        leadId: bobId,
      });

    expect(created.status).toBe(201);
    expect(created.body.success).toBe(true);
    expect(created.body.data).toMatchObject({
      workspaceId: workspaceA,
      name: "Core Platform",
      key: "CORE",
      status: "ACTIVE",
      issueSequence: 0,
      leadId: bobId,
    });
    expect(store.activities).toHaveLength(1);
    expect(store.activities[0]?.action).toBe("PROJECT_CREATED");

    const duplicate = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/projects`)
      .set("Authorization", bearerFor(aliceId))
      .send({ name: "Duplicate Key", key: "CORE" });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe(API_ERROR_CODES.CONFLICT_DUPLICATE);

    const otherWorkspaceSameKey = await request(app)
      .post(`/api/v1/workspaces/${workspaceB}/projects`)
      .set("Authorization", bearerFor(outsiderId))
      .send({ name: "External Core", key: "CORE" });
    expect(otherWorkspaceSameKey.status).toBe(201);
  });

  it("rejects assigning a project lead from outside the workspace", async () => {
    const response = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/projects`)
      .set("Authorization", bearerFor(aliceId))
      .send({
        name: "API Gateway",
        key: "GW",
        leadId: outsiderId,
      });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe(API_ERROR_CODES.VALIDATION_ERROR);
  });

  it("supports paginated filtering, cross-workspace protection, updating, and soft archiving", async () => {
    const p1 = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/projects`)
      .set("Authorization", bearerFor(aliceId))
      .send({ name: "Billing Service", key: "BILL", status: "ACTIVE" });
    const p2 = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/projects`)
      .set("Authorization", bearerFor(aliceId))
      .send({ name: "Design System", key: "UI", status: "ON_HOLD" });
    const pOther = await request(app)
      .post(`/api/v1/workspaces/${workspaceB}/projects`)
      .set("Authorization", bearerFor(outsiderId))
      .send({ name: "Secret Workspace B Project", key: "SEC" });

    expect(p1.status).toBe(201);
    expect(p2.status).toBe(201);
    expect(pOther.status).toBe(201);

    const crossTenantGet = await request(app)
      .get(`/api/v1/workspaces/${workspaceA}/projects/${pOther.body.data.id}`)
      .set("Authorization", bearerFor(aliceId));
    expect(crossTenantGet.status).toBe(404);

    const filtered = await request(app)
      .get(`/api/v1/workspaces/${workspaceA}/projects?status=ACTIVE&search=bill&page=1&limit=10`)
      .set("Authorization", bearerFor(aliceId));
    expect(filtered.status).toBe(200);
    expect(filtered.body.data).toHaveLength(1);
    expect(filtered.body.data[0].key).toBe("BILL");
    expect(filtered.body.meta.pagination).toEqual({
      page: 1,
      limit: 10,
      total: 1,
      totalPages: 1,
    });

    const emptyPatch = await request(app)
      .patch(`/api/v1/workspaces/${workspaceA}/projects/${p1.body.data.id}`)
      .set("Authorization", bearerFor(aliceId))
      .send({});
    expect(emptyPatch.status).toBe(400);

    const updated = await request(app)
      .patch(`/api/v1/workspaces/${workspaceA}/projects/${p1.body.data.id}`)
      .set("Authorization", bearerFor(aliceId))
      .send({
        name: "Billing & Subscriptions",
        deadline: "2026-12-31T00:00:00.000Z",
      });
    expect(updated.status).toBe(200);
    expect(updated.body.data.name).toBe("Billing & Subscriptions");

    const archived = await request(app)
      .delete(`/api/v1/workspaces/${workspaceA}/projects/${p2.body.data.id}`)
      .set("Authorization", bearerFor(aliceId));
    expect(archived.status).toBe(200);
    expect(archived.body.data.status).toBe("ARCHIVED");
    expect(archived.body.data.archivedAt).not.toBeNull();

    const defaultList = await request(app)
      .get(`/api/v1/workspaces/${workspaceA}/projects`)
      .set("Authorization", bearerFor(aliceId));
    expect(defaultList.body.data).toHaveLength(1);

    const withArchived = await request(app)
      .get(`/api/v1/workspaces/${workspaceA}/projects?includeArchived=true`)
      .set("Authorization", bearerFor(aliceId));
    expect(withArchived.body.data).toHaveLength(2);
  });

  it("supports restoring archived projects, computing project overview statistics, and managing project members with RBAC", async () => {
    const devId = randomUUID();
    store.seedWorkspace(workspaceA, [
      { userId: aliceId, role: "ADMIN" },
      { userId: bobId, role: "MANAGER" },
      { userId: devId, role: "DEVELOPER" },
    ]);

    const projectRes = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/projects`)
      .set("Authorization", bearerFor(aliceId))
      .send({ name: "Search Index", key: "SRCH", leadId: bobId });
    const projectId = projectRes.body.data.id as string;

    // Create 3 issues: 1 DONE, 1 overdue TODO, 1 IN_PROGRESS
    await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/issues`)
      .set("Authorization", bearerFor(aliceId))
      .send({ projectId, title: "Index documents", status: "DONE", priority: "HIGH" });

    await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/issues`)
      .set("Authorization", bearerFor(aliceId))
      .send({
        projectId,
        title: "Overdue migration",
        status: "TODO",
        priority: "URGENT",
        dueDate: "2020-01-01T00:00:00.000Z",
      });

    await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/issues`)
      .set("Authorization", bearerFor(aliceId))
      .send({ projectId, title: "Tune ranking weights", status: "IN_PROGRESS", priority: "LOW" });

    // Archive and restore project
    const archived = await request(app)
      .delete(`/api/v1/workspaces/${workspaceA}/projects/${projectId}`)
      .set("Authorization", bearerFor(bobId));
    expect(archived.status).toBe(200);
    expect(archived.body.data.archivedAt).not.toBeNull();

    const devRestoreDenied = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/projects/${projectId}/restore`)
      .set("Authorization", bearerFor(devId));
    expect(devRestoreDenied.status).toBe(403);

    const restored = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/projects/${projectId}/restore`)
      .set("Authorization", bearerFor(bobId));
    expect(restored.status).toBe(200);
    expect(restored.body.data.status).toBe("ACTIVE");
    expect(restored.body.data.archivedAt).toBeNull();

    // Add project member & verify cross-workspace isolation
    const bobWorkspaceMemberId = store.getOrCreateWorkspaceMemberId(workspaceA, bobId);
    const outsiderWorkspaceMemberId = store.getOrCreateWorkspaceMemberId(workspaceB, outsiderId);

    const crossMemberRejected = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/projects/${projectId}/members`)
      .set("Authorization", bearerFor(aliceId))
      .send({ workspaceMemberId: outsiderWorkspaceMemberId, projectRole: "MEMBER" });
    expect(crossMemberRejected.status).toBe(400);

    const devAddDenied = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/projects/${projectId}/members`)
      .set("Authorization", bearerFor(devId))
      .send({ workspaceMemberId: bobWorkspaceMemberId, projectRole: "MEMBER" });
    expect(devAddDenied.status).toBe(403);

    const added = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/projects/${projectId}/members`)
      .set("Authorization", bearerFor(aliceId))
      .send({ workspaceMemberId: bobWorkspaceMemberId, projectRole: "MANAGER" });
    expect(added.status).toBe(201);
    const projectMemberId = added.body.data.id as string;

    const dupAdd = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/projects/${projectId}/members`)
      .set("Authorization", bearerFor(aliceId))
      .send({ workspaceMemberId: bobWorkspaceMemberId, projectRole: "MEMBER" });
    expect(dupAdd.status).toBe(409);

    // Fetch live overview + stats + members
    const overview = await request(app)
      .get(`/api/v1/workspaces/${workspaceA}/projects/${projectId}/overview`)
      .set("Authorization", bearerFor(devId));
    expect(overview.status).toBe(200);
    expect(overview.body.data.stats).toMatchObject({
      totalIssues: 3,
      openIssues: 2,
      completedIssues: 1,
      overdueIssues: 1,
      completionRate: 33,
    });
    expect(overview.body.data.members).toHaveLength(1);

    // Update project member role & remove
    const updatedRole = await request(app)
      .patch(`/api/v1/workspaces/${workspaceA}/projects/${projectId}/members/${projectMemberId}`)
      .set("Authorization", bearerFor(bobId))
      .send({ projectRole: "MEMBER" });
    expect(updatedRole.status).toBe(200);
    expect(updatedRole.body.data.projectRole).toBe("MEMBER");

    const removed = await request(app)
      .delete(`/api/v1/workspaces/${workspaceA}/projects/${projectId}/members/${projectMemberId}`)
      .set("Authorization", bearerFor(bobId));
    expect(removed.status).toBe(200);

    const remaining = await request(app)
      .get(`/api/v1/workspaces/${workspaceA}/projects/${projectId}/members`)
      .set("Authorization", bearerFor(devId));
    expect(remaining.body.data).toHaveLength(0);
  });
});
