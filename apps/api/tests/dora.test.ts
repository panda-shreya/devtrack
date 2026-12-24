import { createHmac, randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "@jest/globals";
import request from "supertest";
import { createApp } from "../src/app.js";
import { InMemoryCacheStore } from "../src/utils/cache.js";
import {
  bearerFor,
  InMemoryDevTrackStore,
  InMemoryDoraRepository,
  InMemoryProjectRepository,
  InMemoryWorkspaceMembershipResolver,
} from "./helpers/in-memory-repositories.js";

describe("Day 33 — DORA Engineering Delivery Metrics", () => {
  let store: InMemoryDevTrackStore;
  let cacheStore: InMemoryCacheStore;
  let app: ReturnType<typeof createApp>;

  const webhookSecret = "devtrack_test_github_webhook_secret_32_chars";
  const minuteMs = 60 * 1000;
  const hourMs = 60 * minuteMs;
  const dayMs = 24 * hourMs;

  let workspaceId: string;
  let otherWorkspaceId: string;
  let engineerId: string;
  let outsiderId: string;
  let projectId: string;
  let foreignProjectId: string;

  beforeEach(() => {
    store = new InMemoryDevTrackStore();
    cacheStore = new InMemoryCacheStore();

    workspaceId = randomUUID();
    otherWorkspaceId = randomUUID();
    engineerId = randomUUID();
    outsiderId = randomUUID();
    projectId = randomUUID();
    foreignProjectId = randomUUID();

    store.seedWorkspace(workspaceId, [{ userId: engineerId, role: "DEVELOPER" }]);
    store.seedWorkspace(otherWorkspaceId, [{ userId: outsiderId, role: "ADMIN" }]);

    const now = new Date();
    store.users.set(engineerId, {
      id: engineerId,
      name: "Dev Engineer",
      email: "dev@devtrack.io",
      passwordHash: "hash",
      avatarUrl: null,
      createdAt: now,
      updatedAt: now,
    });

    store.projects.set(projectId, {
      id: projectId,
      workspaceId,
      name: "API Gateway",
      key: "GATE",
      description: "Edge gateway service",
      status: "ACTIVE",
      deadline: null,
      issueSequence: 3,
      leadId: engineerId,
      leadName: "Dev Engineer",
      archivedAt: null,
      issueCount: 3,
      memberCount: 1,
      createdAt: now,
      updatedAt: now,
    });

    store.projects.set(foreignProjectId, {
      id: foreignProjectId,
      workspaceId: otherWorkspaceId,
      name: "External Service",
      key: "EXT",
      description: null,
      status: "ACTIVE",
      deadline: null,
      issueSequence: 1,
      leadId: outsiderId,
      leadName: "Outsider",
      archivedAt: null,
      issueCount: 1,
      memberCount: 1,
      createdAt: now,
      updatedAt: now,
    });

    app = createApp({
      projectRepository: new InMemoryProjectRepository(store),
      doraRepository: new InMemoryDoraRepository(store),
      membershipResolver: new InMemoryWorkspaceMembershipResolver(store),
      cacheStore,
      githubWebhookSecret: webhookSecret,
    });
  });

  it("returns INSUFFICIENT_DATA with null metrics when no deployment events exist (never uses issue completion)", async () => {
    // Seed a DONE issue to prove DORA never fakes metrics from issues
    store.issues.set(randomUUID(), {
      id: randomUUID(),
      workspaceId,
      projectId,
      projectKey: "GATE",
      number: 1,
      key: "GATE-1",
      title: "Completed issue should not count as deployment",
      description: "",
      type: "TASK",
      status: "DONE",
      priority: "MEDIUM",
      severity: "MEDIUM",
      aiCategory: null,
      position: 1000,
      reporterId: engineerId,
      reporterName: "Dev Engineer",
      assigneeId: engineerId,
      assigneeName: "Dev Engineer",
      labels: [],
      dueDate: null,
      archivedAt: null,
      createdAt: new Date(Date.now() - 2 * dayMs),
      updatedAt: new Date(),
    });

    const res = await request(app)
      .get(`/api/v1/workspaces/${workspaceId}/dora?range=30d`)
      .set("Authorization", bearerFor(engineerId));

    expect(res.status).toBe(200);
    expect(res.body.data.overallTier).toBe("INSUFFICIENT_DATA");
    expect(res.body.data.metrics.deploymentFrequency.totalDeployments).toBe(0);
    expect(res.body.data.metrics.deploymentFrequency.rating).toBe("INSUFFICIENT_DATA");
    expect(res.body.data.metrics.leadTimeForChanges.medianHours).toBeNull();
    expect(res.body.data.metrics.changeFailureRate.ratePct).toBeNull();
    expect(res.body.data.metrics.failedDeploymentRecoveryTime.medianMinutes).toBeNull();
  });

  it("computes the 4 DORA metrics from manual deployments, validates timestamps, and caches/invalidates", async () => {
    const nowMs = Date.now();

    // 1. Successful deploy (lead time = 120 mins = 2h)
    const d1 = await request(app)
      .post(`/api/v1/workspaces/${workspaceId}/dora/deployments`)
      .set("Authorization", bearerFor(engineerId))
      .send({
        projectId,
        environment: "production",
        commitSha: "a1b2c3d",
        versionTag: "v1.2.0",
        status: "SUCCESS",
        commitTimestamp: new Date(nowMs - 4 * dayMs - 2 * hourMs).toISOString(),
        deployedAt: new Date(nowMs - 4 * dayMs).toISOString(),
      });
    expect(d1.status).toBe(201);

    // 2. Failed deploy (lead time = 60 mins = 1h), unresolved initially
    const d2 = await request(app)
      .post(`/api/v1/workspaces/${workspaceId}/dora/deployments`)
      .set("Authorization", bearerFor(engineerId))
      .send({
        projectId,
        environment: "production",
        commitSha: "d4e5f6a",
        versionTag: "v1.2.1",
        status: "FAILED",
        commitTimestamp: new Date(nowMs - 2 * dayMs - 1 * hourMs).toISOString(),
        deployedAt: new Date(nowMs - 2 * dayMs).toISOString(),
      });
    expect(d2.status).toBe(201);

    // Invalid timestamp guard: commitTimestamp > deployedAt
    const badTs = await request(app)
      .post(`/api/v1/workspaces/${workspaceId}/dora/deployments`)
      .set("Authorization", bearerFor(engineerId))
      .send({
        projectId,
        environment: "production",
        commitSha: "deadbee",
        status: "SUCCESS",
        commitTimestamp: new Date(nowMs + hourMs).toISOString(),
        deployedAt: new Date(nowMs).toISOString(),
      });
    expect(badTs.status).toBe(400);

    // Initial report -> MISS, 2 total, 1 failure (50%), 1 unresolved incident
    const firstReport = await request(app)
      .get(`/api/v1/workspaces/${workspaceId}/dora?range=7d&environment=production`)
      .set("Authorization", bearerFor(engineerId));
    expect(firstReport.status).toBe(200);
    expect(firstReport.headers["x-cache"]).toBe("MISS");
    expect(firstReport.body.data.metrics.deploymentFrequency.totalDeployments).toBe(2);
    expect(firstReport.body.data.metrics.deploymentFrequency.deploymentsPerWeek).toBe(2);
    expect(firstReport.body.data.metrics.leadTimeForChanges.sampleSize).toBe(2);
    expect(firstReport.body.data.metrics.leadTimeForChanges.medianMinutes).toBe(90);
    expect(firstReport.body.data.metrics.changeFailureRate.ratePct).toBe(50);
    expect(
      firstReport.body.data.metrics.failedDeploymentRecoveryTime.unresolvedIncidentsCount,
    ).toBe(1);

    // Second GET -> cache HIT
    const cachedReport = await request(app)
      .get(`/api/v1/workspaces/${workspaceId}/dora?range=7d&environment=production`)
      .set("Authorization", bearerFor(engineerId));
    expect(cachedReport.headers["x-cache"]).toBe("HIT");

    // Mark failed deployment recovered 30 minutes later -> invalidates cache
    const recoverRes = await request(app)
      .patch(`/api/v1/workspaces/${workspaceId}/dora/deployments/${d2.body.data.id}/recover`)
      .set("Authorization", bearerFor(engineerId))
      .send({
        recoveredAt: new Date(nowMs - 2 * dayMs + 30 * minuteMs).toISOString(),
      });
    expect(recoverRes.status).toBe(200);

    const updatedReport = await request(app)
      .get(`/api/v1/workspaces/${workspaceId}/dora?range=7d&environment=production`)
      .set("Authorization", bearerFor(engineerId));
    expect(updatedReport.headers["x-cache"]).toBe("MISS");
    expect(
      updatedReport.body.data.metrics.failedDeploymentRecoveryTime.unresolvedIncidentsCount,
    ).toBe(0);
    expect(updatedReport.body.data.metrics.failedDeploymentRecoveryTime.medianMinutes).toBe(30);
    expect(updatedReport.body.data.metrics.failedDeploymentRecoveryTime.rating).toBe("ELITE");
  });

  it("ingests signed GitHub Actions webhooks and enforces HMAC verification and workspace isolation", async () => {
    const payload = {
      projectKey: "GATE",
      environment: "production",
      commitSha: "f00ba77",
      versionTag: "v2.0.0",
      status: "SUCCESS",
      commitTimestamp: new Date(Date.now() - 45 * minuteMs).toISOString(),
      deployedAt: new Date().toISOString(),
    };
    const bodyText = JSON.stringify(payload);
    const validSig =
      "sha256=" + createHmac("sha256", webhookSecret).update(bodyText, "utf8").digest("hex");

    // Missing / invalid signature rejected
    const badSigRes = await request(app)
      .post(`/api/v1/workspaces/${workspaceId}/dora/webhooks/github`)
      .set("Content-Type", "application/json")
      .set("X-Hub-Signature-256", "sha256=invalid")
      .send(bodyText);
    expect(badSigRes.status).toBe(401);

    // Valid signed GitHub Actions payload succeeds
    const validRes = await request(app)
      .post(`/api/v1/workspaces/${workspaceId}/dora/webhooks/github`)
      .set("Content-Type", "application/json")
      .set("X-Hub-Signature-256", validSig)
      .send(bodyText);
    expect(validRes.status).toBe(201);
    expect(validRes.body.data.source).toBe("GITHUB_ACTIONS");
    expect(validRes.body.data.projectKey).toBe("GATE");

    // Cross-workspace access blocked
    const denied = await request(app)
      .get(`/api/v1/workspaces/${workspaceId}/dora`)
      .set("Authorization", bearerFor(outsiderId));
    expect(denied.status).toBe(403);

    const crossProject = await request(app)
      .get(`/api/v1/workspaces/${workspaceId}/dora?projectId=${foreignProjectId}`)
      .set("Authorization", bearerFor(engineerId));
    expect(crossProject.status).toBe(404);
  });
});
