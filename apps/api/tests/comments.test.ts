import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "@jest/globals";
import { API_ERROR_CODES } from "@devtrack/shared";
import request from "supertest";
import { createApp } from "../src/app.js";
import {
  bearerFor,
  InMemoryCommentRepository,
  InMemoryDevTrackStore,
  InMemoryIssueRepository,
  InMemoryProjectRepository,
  InMemoryWorkspaceMembershipResolver,
} from "./helpers/in-memory-repositories.js";

describe("Comments & Discussion API (/api/v1/workspaces/:workspaceId/issues/:issueId/comments)", () => {
  const workspaceA = randomUUID();
  const workspaceB = randomUUID();
  const adminId = randomUUID();
  const managerId = randomUUID();
  const devAId = randomUUID();
  const devBId = randomUUID();
  const outsiderId = randomUUID();

  let store: InMemoryDevTrackStore;
  let app: ReturnType<typeof createApp>;
  let projectAId: string;
  let issueAId: string;
  let issueAKey: string;
  let secondIssueId: string;

  beforeEach(async () => {
    store = new InMemoryDevTrackStore();
    store.seedWorkspace(workspaceA, [
      { userId: adminId, role: "ADMIN" },
      { userId: managerId, role: "MANAGER" },
      { userId: devAId, role: "DEVELOPER" },
      { userId: devBId, role: "DEVELOPER" },
    ]);
    store.seedWorkspace(workspaceB, [{ userId: outsiderId, role: "ADMIN" }]);

    const now = new Date();
    for (const [id, name] of [
      [adminId, "Alice Admin"],
      [managerId, "Marcus Manager"],
      [devAId, "Dev A"],
      [devBId, "Dev B"],
    ] as const) {
      store.users.set(id, {
        id,
        email: `${name.toLowerCase().replace(/\s+/g, ".")}@devtrack.io`,
        name,
        avatarUrl: null,
        passwordHash: "hash",
        createdAt: now,
        updatedAt: now,
      });
    }

    app = createApp({
      membershipResolver: new InMemoryWorkspaceMembershipResolver(store),
      projectRepository: new InMemoryProjectRepository(store),
      issueRepository: new InMemoryIssueRepository(store),
      commentRepository: new InMemoryCommentRepository(store),
    });

    const pA = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/projects`)
      .set("Authorization", bearerFor(adminId))
      .send({ name: "Core Engine", key: "ENG" });
    projectAId = pA.body.data.id;

    const issueRes = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/issues`)
      .set("Authorization", bearerFor(devAId))
      .send({ projectId: projectAId, title: "Investigate timeout spike" });
    issueAId = issueRes.body.data.id;
    issueAKey = issueRes.body.data.key;

    const issue2Res = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/issues`)
      .set("Authorization", bearerFor(devAId))
      .send({ projectId: projectAId, title: "Second issue scope check" });
    secondIssueId = issue2Res.body.data.id;
  });

  it("creates, lists with pagination, updates as author only, and logs activity events", async () => {
    // Support issue key lookup (e.g. ENG-1) as well as UUID
    const created = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/issues/${issueAKey.toLowerCase()}/comments`)
      .set("Authorization", bearerFor(devAId))
      .send({ body: "Reproduced on slow 3G throttling profile." });

    expect(created.status).toBe(201);
    const commentId = created.body.data.id as string;
    expect(created.body.data.authorId).toBe(devAId);
    expect(created.body.data.authorName).toBe("Dev A");
    expect(created.body.data.editedAt).toBeNull();

    const second = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/issues/${issueAId}/comments`)
      .set("Authorization", bearerFor(devBId))
      .send({ body: "Check connection pool exhaustion threshold." });
    expect(second.status).toBe(201);

    const listAsc = await request(app)
      .get(`/api/v1/workspaces/${workspaceA}/issues/${issueAKey}/comments?page=1&limit=10`)
      .set("Authorization", bearerFor(adminId));
    expect(listAsc.status).toBe(200);
    expect(listAsc.body.data).toHaveLength(2);
    expect(listAsc.body.meta.pagination.total).toBe(2);

    // Non-author (even ADMIN) cannot rewrite another user's comment
    const nonAuthorEdit = await request(app)
      .patch(`/api/v1/workspaces/${workspaceA}/issues/${issueAId}/comments/${commentId}`)
      .set("Authorization", bearerFor(adminId))
      .send({ body: "Altered by admin" });
    expect(nonAuthorEdit.status).toBe(403);
    expect(nonAuthorEdit.body.error.code).toBe(API_ERROR_CODES.FORBIDDEN_INSUFFICIENT_ROLE);

    // Author edit updates body and sets editedAt timestamp
    const authorEdit = await request(app)
      .patch(`/api/v1/workspaces/${workspaceA}/issues/${issueAId}/comments/${commentId}`)
      .set("Authorization", bearerFor(devAId))
      .send({ body: "Reproduced on slow 3G with 5MB payload." });
    expect(authorEdit.status).toBe(200);
    expect(authorEdit.body.data.body).toBe("Reproduced on slow 3G with 5MB payload.");
    expect(authorEdit.body.data.editedAt).not.toBeNull();

    // Activity history includes COMMENT_ADDED and COMMENT_EDITED
    const activities = await request(app)
      .get(`/api/v1/workspaces/${workspaceA}/issues/${issueAKey}/activities`)
      .set("Authorization", bearerFor(devAId));
    expect(activities.status).toBe(200);
    expect(activities.body.data.map((a: { action: string }) => a.action)).toEqual(
      expect.arrayContaining(["COMMENT_ADDED", "COMMENT_EDITED"]),
    );
  });

  it("enforces deletion RBAC (author or manager/admin) and blocks developer deleting others", async () => {
    const devAComment = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/issues/${issueAId}/comments`)
      .set("Authorization", bearerFor(devAId))
      .send({ body: "First comment from Dev A" });
    const commentId = devAComment.body.data.id as string;

    // Dev B cannot delete Dev A's comment
    const devBDelete = await request(app)
      .delete(`/api/v1/workspaces/${workspaceA}/issues/${issueAId}/comments/${commentId}`)
      .set("Authorization", bearerFor(devBId));
    expect(devBDelete.status).toBe(403);
    expect(devBDelete.body.error.code).toBe(API_ERROR_CODES.FORBIDDEN_INSUFFICIENT_ROLE);

    // Manager CAN moderate/delete Dev A's comment
    const managerDelete = await request(app)
      .delete(`/api/v1/workspaces/${workspaceA}/issues/${issueAId}/comments/${commentId}`)
      .set("Authorization", bearerFor(managerId));
    expect(managerDelete.status).toBe(200);
    expect(managerDelete.body.data.deleted).toBe(true);

    const listAfter = await request(app)
      .get(`/api/v1/workspaces/${workspaceA}/issues/${issueAId}/comments`)
      .set("Authorization", bearerFor(devAId));
    expect(listAfter.body.data).toHaveLength(0);

    const activities = await request(app)
      .get(`/api/v1/workspaces/${workspaceA}/issues/${issueAId}/activities`)
      .set("Authorization", bearerFor(devAId));
    expect(activities.body.data.map((a: { action: string }) => a.action)).toContain(
      "COMMENT_DELETED",
    );
  });

  it("enforces workspace isolation, cross-issue scoping, and archived issue comment locks", async () => {
    const created = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/issues/${issueAId}/comments`)
      .set("Authorization", bearerFor(devAId))
      .send({ body: "Workspace A confidential discussion" });
    const commentId = created.body.data.id as string;

    // Workspace B member is denied
    const outsiderRead = await request(app)
      .get(`/api/v1/workspaces/${workspaceA}/issues/${issueAId}/comments`)
      .set("Authorization", bearerFor(outsiderId));
    expect(outsiderRead.status).toBe(403);
    expect(outsiderRead.body.error.code).toBe(API_ERROR_CODES.FORBIDDEN_NOT_WORKSPACE_MEMBER);

    // Cannot target commentId from another issue inside workspace A
    const wrongIssueEdit = await request(app)
      .patch(`/api/v1/workspaces/${workspaceA}/issues/${secondIssueId}/comments/${commentId}`)
      .set("Authorization", bearerFor(devAId))
      .send({ body: "Cross-issue leak" });
    expect(wrongIssueEdit.status).toBe(404);

    // Archiving issueA blocks adding new comments while allowing reads
    await request(app)
      .delete(`/api/v1/workspaces/${workspaceA}/issues/${issueAId}`)
      .set("Authorization", bearerFor(adminId));

    const blockedOnArchived = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/issues/${issueAId}/comments`)
      .set("Authorization", bearerFor(adminId))
      .send({ body: "Should be blocked on archived issue" });
    expect(blockedOnArchived.status).toBe(400);
    expect(blockedOnArchived.body.error.code).toBe(API_ERROR_CODES.VALIDATION_ERROR);
  });
});
