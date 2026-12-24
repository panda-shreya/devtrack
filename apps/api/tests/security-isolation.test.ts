import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "@jest/globals";
import { API_ERROR_CODES } from "@devtrack/shared";
import request from "supertest";
import { createApp } from "../src/app.js";
import {
  bearerFor,
  InMemoryActivityRepository,
  InMemoryAnalyticsRepository,
  InMemoryDevTrackStore,
  InMemoryDoraRepository,
  InMemoryIssueRepository,
  InMemoryProjectRepository,
  InMemoryWorkspaceMembershipResolver,
} from "./helpers/in-memory-repositories.js";

describe("Day 36 — Multi-Tenant Workspace Isolation & RBAC Spoofing Defense", () => {
  let store: InMemoryDevTrackStore;
  let app: ReturnType<typeof createApp>;

  const workspaceA = randomUUID();
  const workspaceB = randomUUID();
  const adminA = randomUUID();
  const developerA = randomUUID();
  const adminB = randomUUID();
  const projectA = randomUUID();

  beforeEach(() => {
    store = new InMemoryDevTrackStore();
    store.seedWorkspace(workspaceA, [
      { userId: adminA, role: "ADMIN" },
      { userId: developerA, role: "DEVELOPER" },
    ]);
    store.seedWorkspace(workspaceB, [{ userId: adminB, role: "ADMIN" }]);

    const now = new Date();
    store.projects.set(projectA, {
      id: projectA,
      workspaceId: workspaceA,
      name: "Tenant A Core",
      key: "TENA",
      description: null,
      status: "ACTIVE",
      deadline: null,
      issueSequence: 0,
      leadId: adminA,
      leadName: "Admin A",
      archivedAt: null,
      issueCount: 0,
      memberCount: 2,
      createdAt: now,
      updatedAt: now,
    });

    app = createApp({
      projectRepository: new InMemoryProjectRepository(store),
      issueRepository: new InMemoryIssueRepository(store),
      activityRepository: new InMemoryActivityRepository(store),
      analyticsRepository: new InMemoryAnalyticsRepository(store),
      doraRepository: new InMemoryDoraRepository(store),
      membershipResolver: new InMemoryWorkspaceMembershipResolver(store),
    });
  });

  it("blocks cross-workspace access across dashboard, projects, issues, analytics, dora, activities, and jobs", async () => {
    const tokenB = bearerFor(adminB);

    const probes = [
      request(app).get(`/api/v1/workspaces/${workspaceA}/dashboard`).set("Authorization", tokenB),
      request(app).get(`/api/v1/workspaces/${workspaceA}/analytics`).set("Authorization", tokenB),
      request(app).get(`/api/v1/workspaces/${workspaceA}/dora`).set("Authorization", tokenB),
      request(app).get(`/api/v1/workspaces/${workspaceA}/activities`).set("Authorization", tokenB),
      request(app)
        .get(`/api/v1/workspaces/${workspaceA}/projects/${projectA}/overview`)
        .set("Authorization", tokenB),
      request(app).get(`/api/v1/workspaces/${workspaceA}/jobs`).set("Authorization", tokenB),
      request(app)
        .post(`/api/v1/workspaces/${workspaceA}/ai/prioritize`)
        .set("Authorization", tokenB)
        .send({}),
    ];

    const responses = await Promise.all(probes);
    for (const res of responses) {
      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe(API_ERROR_CODES.FORBIDDEN_NOT_WORKSPACE_MEMBER);
    }
  });

  it("ignores client-supplied role spoofing headers or body fields and enforces backend RBAC", async () => {
    const devToken = bearerFor(developerA);

    const createProj = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/projects`)
      .set("Authorization", devToken)
      .set("x-workspace-role", "ADMIN")
      .send({
        name: "Unauthorized Project",
        key: "NOPE",
        role: "ADMIN",
      });

    expect(createProj.status).toBe(403);
    expect(createProj.body.error.code).toBe(API_ERROR_CODES.FORBIDDEN_INSUFFICIENT_ROLE);
  });

  it("rejects unauthenticated and forged bearer tokens cleanly", async () => {
    const unauth = await request(app).get(`/api/v1/workspaces/${workspaceA}/analytics`);
    expect(unauth.status).toBe(401);
    expect(unauth.body.error.code).toBe(API_ERROR_CODES.UNAUTHORIZED);

    const forged = await request(app)
      .get(`/api/v1/workspaces/${workspaceA}/analytics`)
      .set("Authorization", "Bearer forged.jwt.payload");
    expect(forged.status).toBe(401);
    expect(forged.body.error.code).toBe(API_ERROR_CODES.UNAUTHORIZED);
  });
});
