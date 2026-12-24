import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "@jest/globals";
import { API_ERROR_CODES } from "@devtrack/shared";
import request from "supertest";
import { createApp } from "../src/app.js";
import {
  bearerFor,
  InMemoryAuthRepository,
  InMemoryDevTrackStore,
  InMemoryProjectRepository,
  InMemoryWorkspaceMembershipResolver,
  InMemoryWorkspaceRepository,
} from "./helpers/in-memory-repositories.js";

describe("Workspaces Management API (/api/v1/workspaces)", () => {
  let store: InMemoryDevTrackStore;
  let app: ReturnType<typeof createApp>;
  let adminId: string;
  let devUserId: string;
  let outsiderId: string;

  beforeEach(async () => {
    store = new InMemoryDevTrackStore();
    const authRepo = new InMemoryAuthRepository(store);

    const admin = await authRepo.createUser({
      name: "Admin User",
      email: "admin@devtrack.io",
      passwordHash: "hashed",
    });
    const dev = await authRepo.createUser({
      name: "Developer User",
      email: "dev@devtrack.io",
      passwordHash: "hashed",
    });
    const outsider = await authRepo.createUser({
      name: "Outsider User",
      email: "outsider@devtrack.io",
      passwordHash: "hashed",
    });

    adminId = admin.id;
    devUserId = dev.id;
    outsiderId = outsider.id;

    app = createApp({
      authRepository: authRepo,
      membershipResolver: new InMemoryWorkspaceMembershipResolver(store),
      workspaceRepository: new InMemoryWorkspaceRepository(store),
      projectRepository: new InMemoryProjectRepository(store),
    });
  });

  it("creates, reads, updates workspace metadata, and prevents cross-workspace access", async () => {
    const unauth = await request(app).get("/api/v1/workspaces");
    expect(unauth.status).toBe(401);

    const created = await request(app)
      .post("/api/v1/workspaces")
      .set("Authorization", bearerFor(adminId))
      .send({ name: "Core Engineering" });

    expect(created.status).toBe(201);
    const workspaceId = created.body.data.id as string;
    expect(created.body.data).toMatchObject({
      name: "Core Engineering",
      slug: "core-engineering",
      role: "ADMIN",
      membersCount: 1,
    });

    const outsiderRead = await request(app)
      .get(`/api/v1/workspaces/${workspaceId}`)
      .set("Authorization", bearerFor(outsiderId));
    expect(outsiderRead.status).toBe(403);
    expect(outsiderRead.body.error.code).toBe(API_ERROR_CODES.FORBIDDEN_NOT_WORKSPACE_MEMBER);

    const updated = await request(app)
      .patch(`/api/v1/workspaces/${workspaceId}`)
      .set("Authorization", bearerFor(adminId))
      .send({ name: "Core Platform Team", slug: "core-platform" });
    expect(updated.status).toBe(200);
    expect(updated.body.data.name).toBe("Core Platform Team");
    expect(updated.body.data.slug).toBe("core-platform");

    const projectRes = await request(app)
      .post(`/api/v1/workspaces/${workspaceId}/projects`)
      .set("Authorization", bearerFor(adminId))
      .send({ name: "API Gateway", key: "API" });
    expect(projectRes.status).toBe(201);
  });

  it("manages invitations, enforces matching email acceptance, role updates, last-admin protection, and removal", async () => {
    const ws = await request(app)
      .post("/api/v1/workspaces")
      .set("Authorization", bearerFor(adminId))
      .send({ name: "Acme Corp" });
    const workspaceId = ws.body.data.id as string;

    // Invite dev@devtrack.io as DEVELOPER
    const inviteRes = await request(app)
      .post(`/api/v1/workspaces/${workspaceId}/invitations`)
      .set("Authorization", bearerFor(adminId))
      .send({ email: "dev@devtrack.io", role: "DEVELOPER" });

    expect(inviteRes.status).toBe(201);
    const inviteToken = inviteRes.body.data.inviteToken as string;
    expect(inviteRes.body.data.invitation.status).toBe("PENDING");
    expect(inviteRes.body.data.invitation.tokenHash).toBeUndefined();

    // Duplicate active invite must return 409
    const dupInvite = await request(app)
      .post(`/api/v1/workspaces/${workspaceId}/invitations`)
      .set("Authorization", bearerFor(adminId))
      .send({ email: "dev@devtrack.io", role: "MANAGER" });
    expect(dupInvite.status).toBe(409);

    // Wrong user email cannot hijack another person's invite token
    const wrongUserAccept = await request(app)
      .post("/api/v1/workspaces/invitations/accept")
      .set("Authorization", bearerFor(outsiderId))
      .send({ token: inviteToken });
    expect(wrongUserAccept.status).toBe(403);

    // Matching user accepts invitation cleanly
    const acceptRes = await request(app)
      .post("/api/v1/workspaces/invitations/accept")
      .set("Authorization", bearerFor(devUserId))
      .send({ token: inviteToken });
    expect(acceptRes.status).toBe(200);
    expect(acceptRes.body.data.workspace.role).toBe("DEVELOPER");
    const devMemberId = acceptRes.body.data.member.id as string;

    // Reusing an already accepted token fails
    const replayInvite = await request(app)
      .post("/api/v1/workspaces/invitations/accept")
      .set("Authorization", bearerFor(devUserId))
      .send({ token: inviteToken });
    expect(replayInvite.status).toBe(400);

    // DEVELOPER cannot update workspace details, invite others, or change roles
    const devPatchWs = await request(app)
      .patch(`/api/v1/workspaces/${workspaceId}`)
      .set("Authorization", bearerFor(devUserId))
      .send({ name: "Hijacked" });
    expect(devPatchWs.status).toBe(403);
    expect(devPatchWs.body.error.code).toBe(API_ERROR_CODES.FORBIDDEN_INSUFFICIENT_ROLE);

    const devInvite = await request(app)
      .post(`/api/v1/workspaces/${workspaceId}/invitations`)
      .set("Authorization", bearerFor(devUserId))
      .send({ email: "outsider@devtrack.io", role: "DEVELOPER" });
    expect(devInvite.status).toBe(403);

    // ADMIN lists members and promotes dev to MANAGER
    const membersList = await request(app)
      .get(`/api/v1/workspaces/${workspaceId}/members`)
      .set("Authorization", bearerFor(adminId));
    expect(membersList.status).toBe(200);
    expect(membersList.body.data).toHaveLength(2);

    const adminMember = membersList.body.data.find(
      (m: { userId: string }) => m.userId === adminId,
    ) as { id: string };

    // Last ADMIN cannot be demoted or removed
    const demoteLastAdmin = await request(app)
      .patch(`/api/v1/workspaces/${workspaceId}/members/${adminMember.id}`)
      .set("Authorization", bearerFor(adminId))
      .send({ role: "MANAGER" });
    expect(demoteLastAdmin.status).toBe(400);

    const removeLastAdmin = await request(app)
      .delete(`/api/v1/workspaces/${workspaceId}/members/${adminMember.id}`)
      .set("Authorization", bearerFor(adminId));
    expect(removeLastAdmin.status).toBe(400);

    const promoteDev = await request(app)
      .patch(`/api/v1/workspaces/${workspaceId}/members/${devMemberId}`)
      .set("Authorization", bearerFor(adminId))
      .send({ role: "MANAGER" });
    expect(promoteDev.status).toBe(200);
    expect(promoteDev.body.data.role).toBe("MANAGER");

    // ADMIN removes member -> member immediately loses workspace access
    const removedRes = await request(app)
      .delete(`/api/v1/workspaces/${workspaceId}/members/${devMemberId}`)
      .set("Authorization", bearerFor(adminId));
    expect(removedRes.status).toBe(200);

    const removedAccess = await request(app)
      .get(`/api/v1/workspaces/${workspaceId}/projects`)
      .set("Authorization", bearerFor(devUserId));
    expect(removedAccess.status).toBe(403);
    expect(removedAccess.body.error.code).toBe(API_ERROR_CODES.FORBIDDEN_NOT_WORKSPACE_MEMBER);

    // Invite & revoke flow
    const secondInvite = await request(app)
      .post(`/api/v1/workspaces/${workspaceId}/invitations`)
      .set("Authorization", bearerFor(adminId))
      .send({ email: "outsider@devtrack.io", role: "DEVELOPER" });
    const secondInviteId = secondInvite.body.data.invitation.id as string;
    const secondToken = secondInvite.body.data.inviteToken as string;

    const revokeRes = await request(app)
      .delete(`/api/v1/workspaces/${workspaceId}/invitations/${secondInviteId}`)
      .set("Authorization", bearerFor(adminId));
    expect(revokeRes.status).toBe(200);
    expect(revokeRes.body.data.status).toBe("REVOKED");

    const acceptRevoked = await request(app)
      .post("/api/v1/workspaces/invitations/accept")
      .set("Authorization", bearerFor(outsiderId))
      .send({ token: secondToken });
    expect(acceptRevoked.status).toBe(400);

    // Non-existent member 404
    const missingMember = await request(app)
      .delete(`/api/v1/workspaces/${workspaceId}/members/${randomUUID()}`)
      .set("Authorization", bearerFor(adminId));
    expect(missingMember.status).toBe(404);
  });
});
