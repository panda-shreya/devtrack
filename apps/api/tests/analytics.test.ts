import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "@jest/globals";
import request from "supertest";
import { createApp } from "../src/app.js";
import type {
  AIServiceClient,
  AnalyzeIssueGatewayPayload,
  AnalyzeIssueGatewayResult,
  CategorizeIssueGatewayPayload,
  CategorizeIssueGatewayResult,
  EmbedTextsGatewayPayload,
  EmbedTextsGatewayResult,
  ExplainDuplicatesGatewayPayload,
  ExplainDuplicatesGatewayResult,
  ProjectAssistantGatewayPayload,
  ProjectAssistantGatewayResult,
  SummarizeDiscussionGatewayPayload,
  SummarizeDiscussionGatewayResult,
} from "../src/modules/ai/client.js";
import { InMemoryCacheStore } from "../src/utils/cache.js";
import {
  bearerFor,
  InMemoryAnalyticsRepository,
  InMemoryDevTrackStore,
  InMemoryIssueRepository,
  InMemoryProjectRepository,
  InMemoryWorkspaceMembershipResolver,
} from "./helpers/in-memory-repositories.js";

class StubAnalyticsAiClient implements AIServiceClient {
  public readonly assistantPayloads: ProjectAssistantGatewayPayload[] = [];

  async analyzeIssue(_payload: AnalyzeIssueGatewayPayload): Promise<AnalyzeIssueGatewayResult> {
    throw new Error("Not used in analytics test");
  }

  async categorizeIssue(
    _payload: CategorizeIssueGatewayPayload,
  ): Promise<CategorizeIssueGatewayResult> {
    throw new Error("Not used in analytics test");
  }

  async generateEmbeddings(_payload: EmbedTextsGatewayPayload): Promise<EmbedTextsGatewayResult> {
    throw new Error("Not used in analytics test");
  }

  async explainDuplicates(
    _payload: ExplainDuplicatesGatewayPayload,
  ): Promise<ExplainDuplicatesGatewayResult> {
    throw new Error("Not used in analytics test");
  }

  async summarizeDiscussion(
    _payload: SummarizeDiscussionGatewayPayload,
  ): Promise<SummarizeDiscussionGatewayResult> {
    throw new Error("Not used in analytics test");
  }

  async prioritizeIssues(): Promise<never> {
    throw new Error("Not used in analytics test");
  }

  async askProjectAssistant(
    payload: ProjectAssistantGatewayPayload,
  ): Promise<ProjectAssistantGatewayResult> {
    this.assistantPayloads.push(payload);
    return {
      response: {
        answer: `Weekly delivery check for ${payload.context.scopeLabel}: ${payload.context.completedIssues} completed, ${payload.context.overdueIssuesCount} overdue.`,
        verifiedFacts: [
          `${payload.context.openIssues} open issues across ${payload.context.projects.length} project(s).`,
          `${payload.context.overdueIssuesCount} issue(s) have passed their due date.`,
        ],
        recommendations: [
          "Prioritize overdue items before pulling new backlog tasks.",
          "Rebalance open workload away from overloaded engineers.",
        ],
        referencedIssues: payload.context.overdueIssues.slice(0, 3).map((i) => i.key),
        groundingNote: `Grounded on ${payload.context.totalIssues} real issues.`,
      },
      method: "heuristic",
      telemetry: {
        provider: "heuristic",
        model: "deterministic-rules-v1",
        processingTimeMs: 4.2,
        promptTokens: null,
        completionTokens: null,
        totalTokens: null,
        attempts: 1,
        requestId: payload.requestId,
      },
    };
  }
}

describe("Day 32 — Intelligent Project Analytics", () => {
  let store: InMemoryDevTrackStore;
  let aiClient: StubAnalyticsAiClient;
  let cacheStore: InMemoryCacheStore;
  let app: ReturnType<typeof createApp>;

  const dayMs = 24 * 60 * 60 * 1000;
  let workspaceId: string;
  let otherWorkspaceId: string;
  let devAId: string;
  let devBId: string;
  let outsiderId: string;
  let coreProjectId: string;
  let apiProjectId: string;
  let foreignProjectId: string;

  beforeEach(() => {
    store = new InMemoryDevTrackStore();
    aiClient = new StubAnalyticsAiClient();
    cacheStore = new InMemoryCacheStore();

    workspaceId = randomUUID();
    otherWorkspaceId = randomUUID();
    devAId = randomUUID();
    devBId = randomUUID();
    outsiderId = randomUUID();

    store.seedWorkspace(workspaceId, [
      { userId: devAId, role: "ADMIN" },
      { userId: devBId, role: "DEVELOPER" },
    ]);
    store.seedWorkspace(otherWorkspaceId, [{ userId: outsiderId, role: "ADMIN" }]);

    const now = Date.now();
    store.users.set(devAId, {
      id: devAId,
      name: "Alice Chen",
      email: "alice@devtrack.io",
      passwordHash: "hash",
      avatarUrl: null,
      createdAt: new Date(now),
      updatedAt: new Date(now),
    });
    store.users.set(devBId, {
      id: devBId,
      name: "Bob Patel",
      email: "bob@devtrack.io",
      passwordHash: "hash",
      avatarUrl: null,
      createdAt: new Date(now),
      updatedAt: new Date(now),
    });
    store.users.set(outsiderId, {
      id: outsiderId,
      name: "Eve Outsider",
      email: "eve@other.io",
      passwordHash: "hash",
      avatarUrl: null,
      createdAt: new Date(now),
      updatedAt: new Date(now),
    });

    coreProjectId = randomUUID();
    apiProjectId = randomUUID();
    foreignProjectId = randomUUID();

    store.projects.set(coreProjectId, {
      id: coreProjectId,
      workspaceId,
      name: "Core Platform",
      key: "CORE",
      description: "Core backend services",
      status: "ACTIVE",
      deadline: new Date(now + 4 * dayMs),
      issueSequence: 8,
      leadId: devAId,
      leadName: "Alice Chen",
      archivedAt: null,
      issueCount: 7,
      memberCount: 2,
      createdAt: new Date(now - 20 * dayMs),
      updatedAt: new Date(now),
    });

    store.projects.set(apiProjectId, {
      id: apiProjectId,
      workspaceId,
      name: "Public API",
      key: "PAPI",
      description: "External API gateway",
      status: "ACTIVE",
      deadline: new Date(now + 30 * dayMs),
      issueSequence: 2,
      leadId: devBId,
      leadName: "Bob Patel",
      archivedAt: null,
      issueCount: 2,
      memberCount: 2,
      createdAt: new Date(now - 10 * dayMs),
      updatedAt: new Date(now),
    });

    store.projects.set(foreignProjectId, {
      id: foreignProjectId,
      workspaceId: otherWorkspaceId,
      name: "Secret Foreign Project",
      key: "SEC",
      description: null,
      status: "ACTIVE",
      deadline: null,
      issueSequence: 1,
      leadId: outsiderId,
      leadName: "Eve Outsider",
      archivedAt: null,
      issueCount: 1,
      memberCount: 1,
      createdAt: new Date(now - 5 * dayMs),
      updatedAt: new Date(now),
    });

    const seedIssue = (opts: {
      projectId: string;
      projectKey: string;
      num: number;
      title: string;
      status: "BACKLOG" | "TODO" | "IN_PROGRESS" | "IN_REVIEW" | "DONE";
      priority: "LOW" | "MEDIUM" | "HIGH" | "URGENT";
      severity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
      assigneeId: string | null;
      assigneeName: string | null;
      dueOffsetDays: number | null;
      createdAgoDays: number;
      updatedAgoDays: number;
      labels?: string[];
    }) => {
      const id = randomUUID();
      store.issues.set(id, {
        id,
        workspaceId: opts.projectId === foreignProjectId ? otherWorkspaceId : workspaceId,
        projectId: opts.projectId,
        projectKey: opts.projectKey,
        number: opts.num,
        key: `${opts.projectKey}-${opts.num}`,
        title: opts.title,
        description: "",
        type: "BUG",
        status: opts.status,
        priority: opts.priority,
        severity: opts.severity,
        aiCategory: null,
        position: opts.num * 1000,
        reporterId: devAId,
        reporterName: "Alice Chen",
        assigneeId: opts.assigneeId,
        assigneeName: opts.assigneeName,
        labels: (opts.labels ?? []).map((name) => ({ id: randomUUID(), name, color: "#71717a" })),
        dueDate: opts.dueOffsetDays !== null ? new Date(now + opts.dueOffsetDays * dayMs) : null,
        archivedAt: null,
        createdAt: new Date(now - opts.createdAgoDays * dayMs),
        updatedAt: new Date(now - opts.updatedAgoDays * dayMs),
      });
      return id;
    };

    // 7 open issues on Alice (including 2 overdue + blocked/urgent) -> OVERLOADED
    seedIssue({
      projectId: coreProjectId,
      projectKey: "CORE",
      num: 1,
      title: "Auth token expiry race",
      status: "IN_PROGRESS",
      priority: "URGENT",
      severity: "CRITICAL",
      assigneeId: devAId,
      assigneeName: "Alice Chen",
      dueOffsetDays: -3,
      createdAgoDays: 6,
      updatedAgoDays: 1,
      labels: ["blocked"],
    });
    seedIssue({
      projectId: coreProjectId,
      projectKey: "CORE",
      num: 2,
      title: "Redis connection leak",
      status: "TODO",
      priority: "HIGH",
      severity: "HIGH",
      assigneeId: devAId,
      assigneeName: "Alice Chen",
      dueOffsetDays: -1,
      createdAgoDays: 5,
      updatedAgoDays: 1,
    });
    seedIssue({
      projectId: coreProjectId,
      projectKey: "CORE",
      num: 3,
      title: "Queue retry backoff tuning",
      status: "IN_REVIEW",
      priority: "MEDIUM",
      severity: "MEDIUM",
      assigneeId: devAId,
      assigneeName: "Alice Chen",
      dueOffsetDays: 3,
      createdAgoDays: 4,
      updatedAgoDays: 1,
    });
    seedIssue({
      projectId: coreProjectId,
      projectKey: "CORE",
      num: 4,
      title: "Dead letter alert webhook",
      status: "BACKLOG",
      priority: "LOW",
      severity: "LOW",
      assigneeId: devAId,
      assigneeName: "Alice Chen",
      dueOffsetDays: null,
      createdAgoDays: 3,
      updatedAgoDays: 2,
    });
    seedIssue({
      projectId: coreProjectId,
      projectKey: "CORE",
      num: 5,
      title: "Migration lock timeout",
      status: "TODO",
      priority: "HIGH",
      severity: "MEDIUM",
      assigneeId: devAId,
      assigneeName: "Alice Chen",
      dueOffsetDays: 6,
      createdAgoDays: 2,
      updatedAgoDays: 2,
    });
    seedIssue({
      projectId: coreProjectId,
      projectKey: "CORE",
      num: 6,
      title: "Metrics query index",
      status: "IN_PROGRESS",
      priority: "MEDIUM",
      severity: "MEDIUM",
      assigneeId: devAId,
      assigneeName: "Alice Chen",
      dueOffsetDays: null,
      createdAgoDays: 2,
      updatedAgoDays: 1,
    });

    // Completed issues
    const done1 = seedIssue({
      projectId: coreProjectId,
      projectKey: "CORE",
      num: 7,
      title: "Health endpoint hardening",
      status: "DONE",
      priority: "MEDIUM",
      severity: "LOW",
      assigneeId: devBId,
      assigneeName: "Bob Patel",
      dueOffsetDays: -2, // Past due date, but already DONE so NOT overdue!
      createdAgoDays: 5,
      updatedAgoDays: 2,
    });
    const done2 = seedIssue({
      projectId: apiProjectId,
      projectKey: "PAPI",
      num: 1,
      title: "OpenAPI rate limit docs",
      status: "DONE",
      priority: "LOW",
      severity: "LOW",
      assigneeId: devBId,
      assigneeName: "Bob Patel",
      dueOffsetDays: null,
      createdAgoDays: 4,
      updatedAgoDays: 1,
    });
    // One open unassigned issue in Public API
    seedIssue({
      projectId: apiProjectId,
      projectKey: "PAPI",
      num: 2,
      title: "API key rotation UI",
      status: "TODO",
      priority: "MEDIUM",
      severity: "MEDIUM",
      assigneeId: null,
      assigneeName: null,
      dueOffsetDays: 5,
      createdAgoDays: 1,
      updatedAgoDays: 1,
    });
    // Foreign workspace issue (must never leak!)
    seedIssue({
      projectId: foreignProjectId,
      projectKey: "SEC",
      num: 1,
      title: "Foreign confidential issue",
      status: "IN_PROGRESS",
      priority: "URGENT",
      severity: "CRITICAL",
      assigneeId: outsiderId,
      assigneeName: "Eve Outsider",
      dueOffsetDays: -10,
      createdAgoDays: 10,
      updatedAgoDays: 1,
    });

    // Seed activities in last 7 days
    store.activities.push(
      {
        id: randomUUID(),
        workspaceId,
        projectId: coreProjectId,
        issueId: done1,
        actorId: devBId,
        action: "ISSUE_STATUS_CHANGED",
        metadata: { from: "IN_REVIEW", to: "DONE" },
        createdAt: new Date(now - 2 * dayMs),
      },
      {
        id: randomUUID(),
        workspaceId,
        projectId: apiProjectId,
        issueId: done2,
        actorId: devBId,
        action: "ISSUE_CREATED",
        metadata: { key: "PAPI-1" },
        createdAt: new Date(now - 4 * dayMs),
      },
      {
        id: randomUUID(),
        workspaceId,
        projectId: apiProjectId,
        issueId: done2,
        actorId: devBId,
        action: "ISSUE_STATUS_CHANGED",
        metadata: { from: "IN_PROGRESS", to: "DONE" },
        createdAt: new Date(now - 1 * dayMs),
      },
      {
        id: randomUUID(),
        workspaceId,
        projectId: coreProjectId,
        issueId: done1,
        actorId: devAId,
        action: "COMMENT_ADDED",
        metadata: {},
        createdAt: new Date(now - 1 * dayMs),
      },
    );

    const projectRepo = new InMemoryProjectRepository(store);
    const issueRepo = new InMemoryIssueRepository(store);
    const analyticsRepo = new InMemoryAnalyticsRepository(store);
    const membershipResolver = new InMemoryWorkspaceMembershipResolver(store);

    app = createApp({
      projectRepository: projectRepo,
      issueRepository: issueRepo,
      analyticsRepository: analyticsRepo,
      membershipResolver,
      aiClient,
      cacheStore,
    });
  });

  it("computes real KPIs, overdue issues, workload imbalance, trends, project health, and weekly activity", async () => {
    const res = await request(app)
      .get(`/api/v1/workspaces/${workspaceId}/analytics?range=7d`)
      .set("Authorization", bearerFor(devAId));

    expect(res.status).toBe(200);
    expect(res.headers["x-cache"]).toBe("MISS");

    const report = res.body.data;
    expect(report.kpis.totalProjects).toBe(2);
    expect(report.kpis.totalIssues).toBe(9);
    expect(report.kpis.openIssues).toBe(7);
    expect(report.kpis.completedIssues).toBe(2);
    expect(report.kpis.overdueIssues).toBe(2);
    expect(report.kpis.blockedOrCriticalIssues).toBe(1);
    expect(report.kpis.createdLast7Days).toBe(9);
    expect(report.kpis.completedLast7Days).toBe(2);

    // Overdue sorted by priority (URGENT first), done issue excluded
    expect(report.overdueIssues).toHaveLength(2);
    expect(report.overdueIssues[0].key).toBe("CORE-1");
    expect(report.overdueIssues[0].daysOverdue).toBeGreaterThanOrEqual(3);
    expect(report.overdueIssues[1].key).toBe("CORE-2");

    // Upcoming deadlines within 14d (CORE-3, PAPI-2, CORE-5)
    expect(report.upcomingDeadlines.map((d: { key: string }) => d.key)).toEqual([
      "CORE-3",
      "PAPI-2",
      "CORE-5",
    ]);

    // Workload distribution detects Alice OVERLOADED vs Bob 0 open + Unassigned bucket
    expect(report.workload.imbalanceDetected).toBe(true);
    const aliceLoad = report.workload.developers.find(
      (d: { assigneeName: string }) => d.assigneeName === "Alice Chen",
    );
    const unassignedLoad = report.workload.developers.find(
      (d: { assigneeId: string | null }) => d.assigneeId === null,
    );
    expect(aliceLoad?.openIssues).toBe(6);
    expect(aliceLoad?.overdueIssues).toBe(2);
    expect(aliceLoad?.loadStatus).toBe("OVERLOADED");
    expect(unassignedLoad?.openIssues).toBe(1);

    // Completion trends cover 7 daily buckets summing to 9 created / 2 completed
    expect(report.completionTrends).toHaveLength(7);
    const createdSum = report.completionTrends.reduce(
      (acc: number, p: { created: number }) => acc + p.created,
      0,
    );
    const completedSum = report.completionTrends.reduce(
      (acc: number, p: { completed: number }) => acc + p.completed,
      0,
    );
    expect(createdSum).toBe(9);
    expect(completedSum).toBe(2);

    // Project health ranks CORE (at risk / critical) lower than PAPI (healthy)
    const coreHealth = report.projectHealth.find((p: { key: string }) => p.key === "CORE");
    const papiHealth = report.projectHealth.find((p: { key: string }) => p.key === "PAPI");
    expect(coreHealth.healthScore).toBeLessThan(papiHealth.healthScore);
    expect(coreHealth.deadlineProximity).toBe("DUE_SOON");
    expect(coreHealth.riskDrivers.length).toBeGreaterThan(0);

    // Weekly activity records real 7-day events
    expect(report.weeklyActivity.totalEvents7d).toBe(4);
    expect(report.weeklyActivity.statusChanges7d).toBe(2);
    expect(report.weeklyActivity.issuesCreated7d).toBe(1);
    expect(report.weeklyActivity.commentsAdded7d).toBe(1);
    expect(report.weeklyActivity.byDay).toHaveLength(7);
    expect(report.weeklyActivity.heatmapMatrix).toHaveLength(6);
  });

  it("caches analytics responses and invalidates cache when issues mutate", async () => {
    const first = await request(app)
      .get(`/api/v1/workspaces/${workspaceId}/analytics?range=30d`)
      .set("Authorization", bearerFor(devAId));
    expect(first.status).toBe(200);
    expect(first.headers["x-cache"]).toBe("MISS");

    const second = await request(app)
      .get(`/api/v1/workspaces/${workspaceId}/analytics?range=30d`)
      .set("Authorization", bearerFor(devAId));
    expect(second.status).toBe(200);
    expect(second.headers["x-cache"]).toBe("HIT");

    // Mutate issues -> invalidates analytics cache prefix
    const created = await request(app)
      .post(`/api/v1/workspaces/${workspaceId}/issues`)
      .set("Authorization", bearerFor(devAId))
      .send({
        projectId: apiProjectId,
        title: "Newly created analytics invalidation probe",
        status: "TODO",
        priority: "HIGH",
      });
    expect(created.status).toBe(201);

    const third = await request(app)
      .get(`/api/v1/workspaces/${workspaceId}/analytics?range=30d`)
      .set("Authorization", bearerFor(devAId));
    expect(third.status).toBe(200);
    expect(third.headers["x-cache"]).toBe("MISS");
    expect(third.body.data.kpis.totalIssues).toBe(10);
  });

  it("generates grounded AI weekly project summaries and enforces tenant isolation", async () => {
    // Unauthorized outsider rejected
    const denied = await request(app)
      .get(`/api/v1/workspaces/${workspaceId}/analytics`)
      .set("Authorization", bearerFor(outsiderId));
    expect(denied.status).toBe(403);

    // Cross-workspace projectId rejected cleanly
    const crossProj = await request(app)
      .get(`/api/v1/workspaces/${workspaceId}/analytics?projectId=${foreignProjectId}`)
      .set("Authorization", bearerFor(devAId));
    expect(crossProj.status).toBe(404);

    // Scoped weekly summary combines DB analytics + AI narrative
    const summaryRes = await request(app)
      .post(`/api/v1/workspaces/${workspaceId}/analytics/weekly-summary`)
      .set("Authorization", bearerFor(devBId))
      .send({ range: "7d", projectId: coreProjectId, mode: "heuristic" });

    expect(summaryRes.status).toBe(200);
    expect(summaryRes.body.data.scopeLabel).toBe("CORE — Core Platform");
    expect(summaryRes.body.data.metrics.overdueIssues).toBe(2);
    expect(summaryRes.body.data.analyticsHighlights.length).toBeGreaterThanOrEqual(3);
    expect(summaryRes.body.data.narrative.verifiedFacts.length).toBeGreaterThan(0);
    expect(summaryRes.body.data.narrative.recommendations.length).toBeGreaterThan(0);
    expect(aiClient.assistantPayloads).toHaveLength(1);
    expect(aiClient.assistantPayloads[0]?.context.totalIssues).toBe(7);
  });
});
