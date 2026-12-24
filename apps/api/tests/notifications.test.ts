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
  InMemoryNotificationRepository,
  InMemoryProjectRepository,
  InMemoryWorkspaceMembershipResolver,
  InMemoryWorkspaceRepository,
} from "./helpers/in-memory-repositories.js";

describe("Notifications API (/api/v1/notifications & /workspaces/:id/notifications)", () => {
  const workspaceA = randomUUID();
  const workspaceB = randomUUID();
  const adminId = randomUUID();
  const devAId = randomUUID();
  const inviteeId = randomUUID();

  let store: InMemoryDevTrackStore;
  let app: ReturnType<typeof createApp>;
  let projectAId: string;

  beforeEach(async () => {
    store = new InMemoryDevTrackStore();
    store.seedWorkspace(workspaceA, [
      { userId: adminId, role: "ADMIN" },
      { userId: devAId, role: "DEVELOPER" },
    ]);
    store.seedWorkspace(workspaceB, [{ userId: inviteeId, role: "ADMIN" }]);

    const now = new Date();
    for (const [id, name, email] of [
      [adminId, "Alice Admin", "alice@devtrack.io"],
      [devAId, "Shreya Dev", "shreya@devtrack.io"],
      [inviteeId, "Rahul Guest", "rahul@devtrack.io"],
    ] as const) {
      store.users.set(id, {
        id,
        email,
        name,
        avatarUrl: null,
        passwordHash: "hash",
        createdAt: now,
        updatedAt: now,
      });
    }

    const wsRepo = new InMemoryWorkspaceRepository(store);
    app = createApp({
      membershipResolver: new InMemoryWorkspaceMembershipResolver(store),
      workspaceRepository: wsRepo,
      projectRepository: new InMemoryProjectRepository(store),
      issueRepository: new InMemoryIssueRepository(store),
      commentRepository: new InMemoryCommentRepository(store),
      notificationRepository: new InMemoryNotificationRepository(store),
    });

    const pA = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/projects`)
      .set("Authorization", bearerFor(adminId))
      .send({ name: "Core Platform", key: "CORE" });
    projectAId = pA.body.data.id;
  });

  it("emits notifications for issue assignments, status transitions, comments, and workspace invitations", async () => {
    // 1. Admin creates issue assigned to Dev A (within 12h deadline too) -> ISSUE_ASSIGNED
    const dueSoon = new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString();
    const issueRes = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/issues`)
      .set("Authorization", bearerFor(adminId))
      .send({
        projectId: projectAId,
        title: "Fix refresh cookie domain in staging",
        assigneeId: devAId,
        dueDate: dueSoon,
      });
    expect(issueRes.status).toBe(201);
    const issueId = issueRes.body.data.id as string;
    const issueKey = issueRes.body.data.key as string;

    // 2. Dev A moves issue to IN_REVIEW -> notifies Admin (reporter), NOT Dev A (actor)
    const statusRes = await request(app)
      .patch(`/api/v1/workspaces/${workspaceA}/issues/${issueId}`)
      .set("Authorization", bearerFor(devAId))
      .send({ status: "IN_REVIEW" });
    expect(statusRes.status).toBe(200);

    // 3. Admin adds comment -> notifies Dev A (assignee), NOT Admin (actor)
    const commentRes = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/issues/${issueKey}/comments`)
      .set("Authorization", bearerFor(adminId))
      .send({ body: "Verified headers on staging ingress." });
    expect(commentRes.status).toBe(201);

    // Verify Dev A notifications: ISSUE_ASSIGNED + COMMENT_ADDED
    const devNotifs = await request(app)
      .get("/api/v1/notifications")
      .set("Authorization", bearerFor(devAId));
    expect(devNotifs.status).toBe(200);
    expect(devNotifs.body.data.unreadCount).toBe(2);
    expect(devNotifs.body.data.items.map((n: { type: string }) => n.type)).toEqual(
      expect.arrayContaining(["ISSUE_ASSIGNED", "COMMENT_ADDED"]),
    );

    // Verify Admin notifications: ISSUE_STATUS_CHANGED (no self-notification for comment)
    const adminNotifs = await request(app)
      .get(`/api/v1/workspaces/${workspaceA}/notifications`)
      .set("Authorization", bearerFor(adminId));
    expect(adminNotifs.status).toBe(200);
    expect(adminNotifs.body.data.unreadCount).toBe(1);
    expect(adminNotifs.body.data.items[0].type).toBe("ISSUE_STATUS_CHANGED");

    // 4. Inviting existing DevTrack user rahul@devtrack.io generates WORKSPACE_INVITATION alert
    const inviteRes = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/invitations`)
      .set("Authorization", bearerFor(adminId))
      .send({ email: "rahul@devtrack.io", role: "DEVELOPER" });
    expect(inviteRes.status).toBe(201);

    const inviteeNotifs = await request(app)
      .get("/api/v1/notifications")
      .set("Authorization", bearerFor(inviteeId));
    expect(inviteeNotifs.status).toBe(200);
    expect(inviteeNotifs.body.data.items).toHaveLength(1);
    expect(inviteeNotifs.body.data.items[0].type).toBe("WORKSPACE_INVITATION");
  });

  it("scans approaching deadlines idempotently and enforces notification read & isolation checks", async () => {
    const dueIn18Hours = new Date(Date.now() + 18 * 60 * 60 * 1000).toISOString();
    await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/issues`)
      .set("Authorization", bearerFor(devAId))
      .send({
        projectId: projectAId,
        title: "Self-assigned upcoming release task",
        assigneeId: devAId,
        dueDate: dueIn18Hours,
      });

    // Scan approaching deadlines inside workspaceA
    const firstScan = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/notifications/scan-deadlines`)
      .set("Authorization", bearerFor(adminId))
      .send({ withinHours: 24 });
    expect(firstScan.status).toBe(200);
    expect(firstScan.body.data.createdCount).toBe(1);
    expect(firstScan.body.data.notifications[0].type).toBe("DEADLINE_APPROACHING");

    // Repeating the scan immediately must NOT create duplicate deadline alerts
    const secondScan = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/notifications/scan-deadlines`)
      .set("Authorization", bearerFor(adminId))
      .send({ withinHours: 24 });
    expect(secondScan.status).toBe(200);
    expect(secondScan.body.data.createdCount).toBe(0);

    // Non-member cannot scan or read workspaceA notifications
    const outsiderScan = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/notifications/scan-deadlines`)
      .set("Authorization", bearerFor(inviteeId))
      .send({ withinHours: 24 });
    expect(outsiderScan.status).toBe(403);
    expect(outsiderScan.body.error.code).toBe(API_ERROR_CODES.FORBIDDEN_NOT_WORKSPACE_MEMBER);

    const notifId = firstScan.body.data.notifications[0].id as string;

    // Admin cannot mark Dev A's notification as read
    const crossUserMark = await request(app)
      .patch(`/api/v1/notifications/${notifId}/read`)
      .set("Authorization", bearerFor(adminId));
    expect(crossUserMark.status).toBe(404);

    // Dev A marks own notification read
    const readRes = await request(app)
      .patch(`/api/v1/notifications/${notifId}/read`)
      .set("Authorization", bearerFor(devAId));
    expect(readRes.status).toBe(200);
    expect(readRes.body.data.isRead).toBe(true);
    expect(readRes.body.data.readAt).not.toBeNull();

    // Mark-all read clears remaining unread notifications cleanly
    const readAllRes = await request(app)
      .post("/api/v1/notifications/read-all")
      .set("Authorization", bearerFor(devAId))
      .send({});
    expect(readAllRes.status).toBe(200);

    const verifyZero = await request(app)
      .get("/api/v1/notifications?unreadOnly=true")
      .set("Authorization", bearerFor(devAId));
    expect(verifyZero.status).toBe(200);
    expect(verifyZero.body.data.unreadCount).toBe(0);
    expect(verifyZero.body.data.items).toHaveLength(0);
  });
});
