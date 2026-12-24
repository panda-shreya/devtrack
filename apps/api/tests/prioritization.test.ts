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
  PrioritizeIssuesGatewayPayload,
  PrioritizeIssuesGatewayResult,
  ProjectAssistantGatewayPayload,
  ProjectAssistantGatewayResult,
  SummarizeDiscussionGatewayPayload,
  SummarizeDiscussionGatewayResult,
} from "../src/modules/ai/client.js";
import {
  bearerFor,
  InMemoryCommentRepository,
  InMemoryDevTrackStore,
  InMemoryIssueEmbeddingRepository,
  InMemoryIssueRepository,
  InMemoryProjectRepository,
  InMemoryWorkspaceMembershipResolver,
} from "./helpers/in-memory-repositories.js";

class StubPrioritizeAiClient implements AIServiceClient {
  public readonly prioritizePayloads: PrioritizeIssuesGatewayPayload[] = [];

  async analyzeIssue(_payload: AnalyzeIssueGatewayPayload): Promise<AnalyzeIssueGatewayResult> {
    throw new Error("Unused");
  }
  async categorizeIssue(
    _payload: CategorizeIssueGatewayPayload,
  ): Promise<CategorizeIssueGatewayResult> {
    throw new Error("Unused");
  }
  async generateEmbeddings(_payload: EmbedTextsGatewayPayload): Promise<EmbedTextsGatewayResult> {
    throw new Error("Unused");
  }
  async explainDuplicates(
    _payload: ExplainDuplicatesGatewayPayload,
  ): Promise<ExplainDuplicatesGatewayResult> {
    throw new Error("Unused");
  }
  async summarizeDiscussion(
    _payload: SummarizeDiscussionGatewayPayload,
  ): Promise<SummarizeDiscussionGatewayResult> {
    throw new Error("Unused");
  }
  async askProjectAssistant(
    _payload: ProjectAssistantGatewayPayload,
  ): Promise<ProjectAssistantGatewayResult> {
    throw new Error("Unused");
  }

  async prioritizeIssues(
    payload: PrioritizeIssuesGatewayPayload,
  ): Promise<PrioritizeIssuesGatewayResult> {
    this.prioritizePayloads.push(payload);
    return {
      recommendations: payload.issues.map((item) => ({
        issueId: item.issueId,
        key: item.key,
        currentPriority: item.currentPriority,
        recommendedPriority: item.blockingCount > 0 || item.isOverdue ? "URGENT" : "HIGH",
        priorityChanged: true,
        urgencyScore: item.blockingCount > 0 ? 92 : 68,
        reasons: [
          ...(item.blockingCount > 0 ? [`Issue blocks ${item.blockingCount} task(s).`] : []),
          ...(item.affectedUsersCount ? [`Affects ${item.affectedUsersCount} users.`] : []),
        ].concat(["Calculated using severity and deadline exposure."]),
        suggestedAction: `Assign ${item.key} to an available developer after review.`,
        suggestedAssignee: payload.availableDevelopers[0]?.developerName ?? null,
        requiresReview: true,
      })),
      method: "heuristic",
      telemetry: {
        provider: "heuristic",
        model: "priority-scoring-v1",
        processingTimeMs: 5.5,
        promptTokens: null,
        completionTokens: null,
        totalTokens: null,
        attempts: 1,
        requestId: payload.requestId,
      },
      advisoryNote: "Advisory prioritization only — confirm before applying changes.",
    };
  }
}

describe("Day 34 — AI Prioritisation Engine (/api/v1/workspaces/:workspaceId/ai/prioritize)", () => {
  let store: InMemoryDevTrackStore;
  let aiClient: StubPrioritizeAiClient;
  let app: ReturnType<typeof createApp>;

  const workspaceId = randomUUID();
  const otherWorkspaceId = randomUUID();
  const devAId = randomUUID();
  const devBId = randomUUID();
  const outsiderId = randomUUID();
  const projectId = randomUUID();
  const foreignProjectId = randomUUID();
  let blockedIssueId: string;
  let dependentIssueId: string;
  let foreignIssueId: string;

  beforeEach(() => {
    store = new InMemoryDevTrackStore();
    aiClient = new StubPrioritizeAiClient();

    store.seedWorkspace(workspaceId, [
      { userId: devAId, role: "MANAGER" },
      { userId: devBId, role: "DEVELOPER" },
    ]);
    store.seedWorkspace(otherWorkspaceId, [{ userId: outsiderId, role: "ADMIN" }]);

    const now = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;

    store.projects.set(projectId, {
      id: projectId,
      workspaceId,
      name: "Auth & Gateway",
      key: "AUTH",
      description: "Authentication microservice",
      status: "ACTIVE",
      deadline: new Date(now + 2 * dayMs),
      issueSequence: 2,
      leadId: devAId,
      leadName: "Alice",
      archivedAt: null,
      issueCount: 2,
      memberCount: 2,
      createdAt: new Date(now - 10 * dayMs),
      updatedAt: new Date(now),
    });

    store.projects.set(foreignProjectId, {
      id: foreignProjectId,
      workspaceId: otherWorkspaceId,
      name: "Foreign",
      key: "EXT",
      description: null,
      status: "ACTIVE",
      deadline: null,
      issueSequence: 1,
      leadId: outsiderId,
      leadName: "Eve",
      archivedAt: null,
      issueCount: 1,
      memberCount: 1,
      createdAt: new Date(now),
      updatedAt: new Date(now),
    });

    blockedIssueId = randomUUID();
    dependentIssueId = randomUUID();
    foreignIssueId = randomUUID();

    store.issues.set(blockedIssueId, {
      id: blockedIssueId,
      workspaceId,
      projectId,
      projectKey: "AUTH",
      number: 1,
      key: "AUTH-1",
      title: "OAuth callback loop blocks release",
      description: "Critical auth bug blocking AUTH-2.",
      type: "BUG",
      status: "IN_PROGRESS",
      priority: "LOW",
      severity: "CRITICAL",
      aiCategory: "BACKEND",
      position: 1000,
      reporterId: devAId,
      reporterName: "Alice",
      assigneeId: devAId,
      assigneeName: "Alice",
      labels: [{ id: randomUUID(), name: "blocked", color: "#ef4444" }],
      dueDate: new Date(now - dayMs),
      archivedAt: null,
      createdAt: new Date(now - 4 * dayMs),
      updatedAt: new Date(now),
    });

    store.issues.set(dependentIssueId, {
      id: dependentIssueId,
      workspaceId,
      projectId,
      projectKey: "AUTH",
      number: 2,
      key: "AUTH-2",
      title: "Mobile SSO rollout",
      description: "Depends on AUTH-1 completion.",
      type: "FEATURE",
      status: "TODO",
      priority: "MEDIUM",
      severity: "MEDIUM",
      aiCategory: "FRONTEND",
      position: 2000,
      reporterId: devAId,
      reporterName: "Alice",
      assigneeId: devBId,
      assigneeName: "Bob",
      labels: [],
      dueDate: new Date(now + 4 * dayMs),
      archivedAt: null,
      createdAt: new Date(now - 2 * dayMs),
      updatedAt: new Date(now),
    });

    store.issues.set(foreignIssueId, {
      id: foreignIssueId,
      workspaceId: otherWorkspaceId,
      projectId: foreignProjectId,
      projectKey: "EXT",
      number: 1,
      key: "EXT-1",
      title: "Foreign secret",
      description: "",
      type: "BUG",
      status: "TODO",
      priority: "HIGH",
      severity: "HIGH",
      aiCategory: null,
      position: 1000,
      reporterId: outsiderId,
      reporterName: "Eve",
      assigneeId: null,
      assigneeName: null,
      labels: [],
      dueDate: null,
      archivedAt: null,
      createdAt: new Date(now),
      updatedAt: new Date(now),
    });

    app = createApp({
      projectRepository: new InMemoryProjectRepository(store),
      issueRepository: new InMemoryIssueRepository(store),
      commentRepository: new InMemoryCommentRepository(store),
      embeddingRepository: new InMemoryIssueEmbeddingRepository(store),
      membershipResolver: new InMemoryWorkspaceMembershipResolver(store),
      aiClient,
    });
  });

  it("extracts project importance, deadlines, blocking signals, and returns advisory recommendations without mutating DB", async () => {
    const res = await request(app)
      .post(`/api/v1/workspaces/${workspaceId}/ai/prioritize`)
      .set("Authorization", bearerFor(devAId))
      .send({
        issueId: blockedIssueId,
        affectedUsersCount: 450,
        dependencyKeys: ["AUTH-2"],
      });

    expect(res.status).toBe(200);
    expect(res.body.data.recommendations).toHaveLength(1);
    const rec = res.body.data.recommendations[0];
    expect(rec.key).toBe("AUTH-1");
    expect(rec.recommendedPriority).toBe("URGENT");
    expect(rec.requiresReview).toBe(true);

    // Must never silently mutate stored priority in DB
    expect(store.issues.get(blockedIssueId)?.priority).toBe("LOW");

    // Verify full context passed to AI service
    expect(aiClient.prioritizePayloads).toHaveLength(1);
    const sent = aiClient.prioritizePayloads[0]?.issues[0];
    expect(sent?.isBlocked).toBe(true);
    expect(sent?.isOverdue).toBe(true);
    expect(sent?.projectImportance).toBe("CRITICAL");
    expect(sent?.affectedUsersCount).toBe(450);
    expect(sent?.blockingCount).toBeGreaterThanOrEqual(1);
  });

  it("enforces strict workspace isolation for single-issue and workspace-wide prioritization", async () => {
    const crossIssue = await request(app)
      .post(`/api/v1/workspaces/${workspaceId}/ai/prioritize`)
      .set("Authorization", bearerFor(devAId))
      .send({ issueId: foreignIssueId });
    expect(crossIssue.status).toBe(404);

    const outsider = await request(app)
      .post(`/api/v1/workspaces/${workspaceId}/ai/prioritize`)
      .set("Authorization", bearerFor(outsiderId))
      .send({});
    expect(outsider.status).toBe(403);
  });
});
