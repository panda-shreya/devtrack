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

describe("Issues CRUD API (/api/v1/workspaces/:workspaceId/issues)", () => {
  const workspaceA = randomUUID();
  const workspaceB = randomUUID();
  const aliceId = randomUUID();
  const bobId = randomUUID();
  const outsiderId = randomUUID();

  let store: InMemoryDevTrackStore;
  let app: ReturnType<typeof createApp>;
  let projectAId: string;
  let projectBId: string;

  beforeEach(async () => {
    store = new InMemoryDevTrackStore();
    store.seedWorkspace(workspaceA, [aliceId, bobId]);
    store.seedWorkspace(workspaceB, [outsiderId]);

    app = createApp({
      membershipResolver: new InMemoryWorkspaceMembershipResolver(store),
      projectRepository: new InMemoryProjectRepository(store),
      issueRepository: new InMemoryIssueRepository(store),
    });

    const pA = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/projects`)
      .set("Authorization", bearerFor(aliceId))
      .send({ name: "DevTrack Core", key: "DEV" });
    projectAId = pA.body.data.id;

    const pB = await request(app)
      .post(`/api/v1/workspaces/${workspaceB}/projects`)
      .set("Authorization", bearerFor(outsiderId))
      .send({ name: "Workspace B App", key: "EXT" });
    projectBId = pB.body.data.id;
  });

  it("creates issues with collision-free sequential project keys and records activity", async () => {
    const first = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/issues`)
      .set("Authorization", bearerFor(aliceId))
      .send({
        projectId: projectAId,
        title: "Implement refresh token rotation",
        description: "Rotate refresh tokens with reuse detection",
        type: "FEATURE",
        status: "TODO",
        priority: "HIGH",
        severity: "HIGH",
        assigneeId: bobId,
      });

    expect(first.status).toBe(201);
    expect(first.body.data).toMatchObject({
      workspaceId: workspaceA,
      projectId: projectAId,
      number: 1,
      key: "DEV-1",
      reporterId: aliceId,
      assigneeId: bobId,
      status: "TODO",
    });

    const second = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/issues`)
      .set("Authorization", bearerFor(bobId))
      .send({
        projectId: projectAId,
        title: "Fix Kanban card flicker on drop",
        type: "BUG",
      });

    expect(second.status).toBe(201);
    expect(second.body.data.number).toBe(2);
    expect(second.body.data.key).toBe("DEV-2");
    expect(second.body.data.reporterId).toBe(bobId);
  });

  it("prevents cross-workspace project references, cross-workspace assignees, and writes to archived projects", async () => {
    const crossProject = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/issues`)
      .set("Authorization", bearerFor(aliceId))
      .send({
        projectId: projectBId,
        title: "Cross tenant project injection",
      });
    expect(crossProject.status).toBe(404);

    const crossAssignee = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/issues`)
      .set("Authorization", bearerFor(aliceId))
      .send({
        projectId: projectAId,
        title: "Cross tenant assignee",
        assigneeId: outsiderId,
      });
    expect(crossAssignee.status).toBe(400);
    expect(crossAssignee.body.error.code).toBe(API_ERROR_CODES.VALIDATION_ERROR);

    await request(app)
      .delete(`/api/v1/workspaces/${workspaceA}/projects/${projectAId}`)
      .set("Authorization", bearerFor(aliceId));

    const archivedProjectIssue = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/issues`)
      .set("Authorization", bearerFor(aliceId))
      .send({
        projectId: projectAId,
        title: "Should fail on archived project",
      });
    expect(archivedProjectIssue.status).toBe(400);
  });

  it("supports filtering, searching, sorting, pagination, status updates, and soft archiving", async () => {
    const i1 = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/issues`)
      .set("Authorization", bearerFor(aliceId))
      .send({
        projectId: projectAId,
        title: "Optimize SQL query on dashboard",
        status: "IN_PROGRESS",
        priority: "URGENT",
        assigneeId: bobId,
      });
    const i2 = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/issues`)
      .set("Authorization", bearerFor(aliceId))
      .send({
        projectId: projectAId,
        title: "Polish dark mode scrollbar contrast",
        status: "BACKLOG",
        priority: "LOW",
      });
    const externalIssue = await request(app)
      .post(`/api/v1/workspaces/${workspaceB}/issues`)
      .set("Authorization", bearerFor(outsiderId))
      .send({
        projectId: projectBId,
        title: "External workspace bug",
      });

    expect(i1.status).toBe(201);
    expect(i2.status).toBe(201);
    expect(externalIssue.status).toBe(201);

    const crossRead = await request(app)
      .get(`/api/v1/workspaces/${workspaceA}/issues/${externalIssue.body.data.id}`)
      .set("Authorization", bearerFor(aliceId));
    expect(crossRead.status).toBe(404);

    const filtered = await request(app)
      .get(
        `/api/v1/workspaces/${workspaceA}/issues?status=IN_PROGRESS&priority=URGENT&search=SQL&sortBy=number&sortOrder=asc`,
      )
      .set("Authorization", bearerFor(aliceId));

    expect(filtered.status).toBe(200);
    expect(filtered.body.data).toHaveLength(1);
    expect(filtered.body.data[0].key).toBe("DEV-1");
    expect(filtered.body.meta.pagination.total).toBe(1);

    const moved = await request(app)
      .patch(`/api/v1/workspaces/${workspaceA}/issues/${i1.body.data.id}`)
      .set("Authorization", bearerFor(bobId))
      .send({ status: "IN_REVIEW", assigneeId: null });

    expect(moved.status).toBe(200);
    expect(moved.body.data.status).toBe("IN_REVIEW");
    expect(moved.body.data.assigneeId).toBeNull();

    const statusActivity = store.activities.find((a) => a.action === "ISSUE_STATUS_CHANGED");
    expect(statusActivity).toBeDefined();
    expect(statusActivity?.metadata).toMatchObject({
      fromStatus: "IN_PROGRESS",
      toStatus: "IN_REVIEW",
    });

    const archived = await request(app)
      .delete(`/api/v1/workspaces/${workspaceA}/issues/${i2.body.data.id}`)
      .set("Authorization", bearerFor(aliceId));
    expect(archived.status).toBe(200);
    expect(archived.body.data.archivedAt).not.toBeNull();

    const activeList = await request(app)
      .get(`/api/v1/workspaces/${workspaceA}/issues`)
      .set("Authorization", bearerFor(aliceId));
    expect(activeList.body.data).toHaveLength(1);

    const fullList = await request(app)
      .get(`/api/v1/workspaces/${workspaceA}/issues?includeArchived=true`)
      .set("Authorization", bearerFor(aliceId));
    expect(fullList.body.data).toHaveLength(2);
  });

  it("supports label assignment/filtering, key-based lookup, activity history, and issue restore", async () => {
    const created = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/issues`)
      .set("Authorization", bearerFor(aliceId))
      .send({
        projectId: projectAId,
        title: "Patch SSRF on webhook fetcher",
        type: "BUG",
        severity: "CRITICAL",
        labels: ["Security", "backend", "security"],
      });

    expect(created.status).toBe(201);
    const issueKey = created.body.data.key as string;
    const issueId = created.body.data.id as string;
    expect(created.body.data.labels.map((l: { name: string }) => l.name)).toEqual([
      "security",
      "backend",
    ]);

    // Fetch issue by key (e.g. DEV-1) instead of UUID
    const byKey = await request(app)
      .get(`/api/v1/workspaces/${workspaceA}/issues/${issueKey.toLowerCase()}`)
      .set("Authorization", bearerFor(bobId));
    expect(byKey.status).toBe(200);
    expect(byKey.body.data.id).toBe(issueId);

    // Filter by label and list workspace labels
    const byLabel = await request(app)
      .get(`/api/v1/workspaces/${workspaceA}/issues?label=SECURITY`)
      .set("Authorization", bearerFor(aliceId));
    expect(byLabel.status).toBe(200);
    expect(byLabel.body.data).toHaveLength(1);

    const workspaceLabels = await request(app)
      .get(`/api/v1/workspaces/${workspaceA}/issues/labels`)
      .set("Authorization", bearerFor(aliceId));
    expect(workspaceLabels.status).toBe(200);
    expect(workspaceLabels.body.data.map((l: { name: string }) => l.name)).toEqual([
      "backend",
      "security",
    ]);

    // Update labels & status, archive, restore, and inspect activity history
    const updated = await request(app)
      .patch(`/api/v1/workspaces/${workspaceA}/issues/${issueId}`)
      .set("Authorization", bearerFor(aliceId))
      .send({ status: "IN_PROGRESS", labels: ["security", "urgent-fix"] });
    expect(updated.status).toBe(200);
    expect(updated.body.data.labels.map((l: { name: string }) => l.name)).toEqual([
      "security",
      "urgent-fix",
    ]);

    await request(app)
      .delete(`/api/v1/workspaces/${workspaceA}/issues/${issueId}`)
      .set("Authorization", bearerFor(aliceId));

    const restored = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/issues/${issueId}/restore`)
      .set("Authorization", bearerFor(aliceId));
    expect(restored.status).toBe(200);
    expect(restored.body.data.archivedAt).toBeNull();

    const activities = await request(app)
      .get(`/api/v1/workspaces/${workspaceA}/issues/${issueKey}/activities`)
      .set("Authorization", bearerFor(bobId));
    expect(activities.status).toBe(200);
    expect(activities.body.data.map((a: { action: string }) => a.action)).toEqual(
      expect.arrayContaining([
        "ISSUE_CREATED",
        "ISSUE_STATUS_CHANGED",
        "ISSUE_ARCHIVED",
        "ISSUE_RESTORED",
      ]),
    );
  });

  it("persists Kanban status/position ordering and rejects unauthorized developer drags", async () => {
    const devId = randomUUID();
    store.seedWorkspace(workspaceA, [
      { userId: aliceId, role: "ADMIN" },
      { userId: bobId, role: "ADMIN" },
      { userId: devId, role: "DEVELOPER" },
    ]);

    const first = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/issues`)
      .set("Authorization", bearerFor(aliceId))
      .send({
        projectId: projectAId,
        title: "Kanban Card Alpha",
        status: "TODO",
      });
    expect(first.status).toBe(201);
    const firstId = first.body.data.id as string;

    const second = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/issues`)
      .set("Authorization", bearerFor(aliceId))
      .send({
        projectId: projectAId,
        title: "Kanban Card Beta",
        status: "TODO",
      });
    expect(second.status).toBe(201);
    const secondId = second.body.data.id as string;

    // Move Beta before Alpha in IN_PROGRESS via fractional positions
    const moveBeta = await request(app)
      .patch(`/api/v1/workspaces/${workspaceA}/issues/${secondId}`)
      .set("Authorization", bearerFor(aliceId))
      .send({ status: "IN_PROGRESS", position: 500 });
    expect(moveBeta.status).toBe(200);
    expect(moveBeta.body.data.status).toBe("IN_PROGRESS");
    expect(moveBeta.body.data.position).toBe(500);

    const moveAlpha = await request(app)
      .patch(`/api/v1/workspaces/${workspaceA}/issues/${firstId}`)
      .set("Authorization", bearerFor(aliceId))
      .send({ status: "IN_PROGRESS", position: 1500 });
    expect(moveAlpha.status).toBe(200);

    const orderedBoard = await request(app)
      .get(
        `/api/v1/workspaces/${workspaceA}/issues?projectId=${projectAId}&status=IN_PROGRESS&sortBy=position&sortOrder=asc`,
      )
      .set("Authorization", bearerFor(devId));
    expect(orderedBoard.status).toBe(200);
    expect(orderedBoard.body.data.map((i: { id: string }) => i.id)).toEqual([secondId, firstId]);

    // Developer cannot move Alice's unassigned issue -> triggers frontend optimistic rollback
    const deniedDrag = await request(app)
      .patch(`/api/v1/workspaces/${workspaceA}/issues/${firstId}`)
      .set("Authorization", bearerFor(devId))
      .send({ status: "DONE", position: 1000 });
    expect(deniedDrag.status).toBe(403);
    expect(deniedDrag.body.error.code).toBe("FORBIDDEN_INSUFFICIENT_ROLE");
  });
});
