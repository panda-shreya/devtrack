import { createHash, randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "@jest/globals";
import request from "supertest";
import { createApp } from "../src/app.js";
import { InMemoryJobQueueService } from "../src/jobs/job-service.js";
import { QUEUE_NAMES } from "../src/jobs/queue-definitions.js";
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
import { createJobHandlers } from "../src/workers/job-processors.js";
import {
  bearerFor,
  InMemoryCommentRepository,
  InMemoryDevTrackStore,
  InMemoryIssueEmbeddingRepository,
  InMemoryIssueRepository,
  InMemoryNotificationRepository,
  InMemoryProjectRepository,
  InMemoryWorkspaceMembershipResolver,
} from "./helpers/in-memory-repositories.js";

class FlakyStubAIClient implements AIServiceClient {
  public failRemaining = 0;
  public alwaysFail = false;

  private maybeThrow(): void {
    if (this.alwaysFail) {
      throw new Error("Upstream LLM permanent 502 failure");
    }
    if (this.failRemaining > 0) {
      this.failRemaining -= 1;
      throw new Error("Transient 503 rate limit");
    }
  }

  async analyzeIssue(payload: AnalyzeIssueGatewayPayload): Promise<AnalyzeIssueGatewayResult> {
    this.maybeThrow();
    return {
      draft: {
        title: "Async analyzed bug draft",
        description: payload.description,
        type: "BUG",
        category: "BACKEND",
        severity: "HIGH",
        priority: "HIGH",
        reproductionSteps: ["Step 1"],
        expectedBehavior: "Works",
        actualBehavior: "Fails",
        reasoning: "Background worker analysis",
        confidence: 0.9,
      },
      telemetry: {
        provider: "gemini",
        model: "gemini-2.5-flash",
        processingTimeMs: 42,
        promptTokens: 60,
        completionTokens: 40,
        totalTokens: 100,
        attempts: 1,
        requestId: payload.requestId,
      },
    };
  }

  async categorizeIssue(
    payload: CategorizeIssueGatewayPayload,
  ): Promise<CategorizeIssueGatewayResult> {
    this.maybeThrow();
    return {
      prediction: {
        category: "BACKEND",
        confidence: 0.9,
        secondaryCategory: null,
        matchedSignals: ["worker"],
        reasoning: "Categorized asynchronously",
      },
      method: "heuristic",
      telemetry: {
        provider: "local-rules",
        model: "heuristic-v1",
        processingTimeMs: 2,
        promptTokens: null,
        completionTokens: null,
        totalTokens: null,
        attempts: 1,
        requestId: payload.requestId,
      },
    };
  }

  async generateEmbeddings(payload: EmbedTextsGatewayPayload): Promise<EmbedTextsGatewayResult> {
    this.maybeThrow();
    return {
      items: payload.texts.map((text, index) => ({
        index,
        contentHash: createHash("sha256").update(text).digest("hex"),
        embedding: [0.9, 0.1, 0.2],
      })),
      dimensions: 3,
      model: "local-semantic-hash-v1",
      method: "local",
      telemetry: {
        provider: "local-hash",
        model: "local-semantic-hash-v1",
        processingTimeMs: 2,
        promptTokens: null,
        completionTokens: null,
        totalTokens: null,
        attempts: 1,
        requestId: payload.requestId,
      },
    };
  }

  async explainDuplicates(
    payload: ExplainDuplicatesGatewayPayload,
  ): Promise<ExplainDuplicatesGatewayResult> {
    return {
      explanations: payload.candidates.map((c) => ({
        issueId: c.issueId,
        explanation: `Match with ${c.key}`,
        overlapAreas: ["backend"],
        recommendedAction: "LIKELY_RELATED",
      })),
      method: "heuristic",
      telemetry: {
        provider: "local-rules",
        model: "heuristic-v1",
        processingTimeMs: 1,
        promptTokens: null,
        completionTokens: null,
        totalTokens: null,
        attempts: 1,
        requestId: payload.requestId,
      },
    };
  }

  async summarizeDiscussion(
    payload: SummarizeDiscussionGatewayPayload,
  ): Promise<SummarizeDiscussionGatewayResult> {
    this.maybeThrow();
    return {
      summary: {
        mainProblem: `${payload.issueKey}: ${payload.title}`,
        importantFindings: ["Worker inspected comments"],
        decisions: ["Adopt BullMQ retries"],
        outstandingQuestions: [],
        suggestedNextActions: ["Monitor DLQ"],
      },
      commentCount: payload.comments.length,
      method: "heuristic",
      telemetry: {
        provider: "local-rules",
        model: "heuristic-v1",
        processingTimeMs: 3,
        promptTokens: null,
        completionTokens: null,
        totalTokens: null,
        attempts: 1,
        requestId: payload.requestId,
      },
    };
  }

  async askProjectAssistant(
    payload: ProjectAssistantGatewayPayload,
  ): Promise<ProjectAssistantGatewayResult> {
    this.maybeThrow();
    return {
      response: {
        answer: `Weekly digest for ${payload.context.scopeLabel}: ${payload.context.openIssues} open issues.`,
        verifiedFacts: [`Total issues: ${payload.context.totalIssues}`],
        recommendations: ["Keep clearing overdue tickets."],
        referencedIssues: [],
        groundingNote: "Grounded weekly report",
      },
      method: "heuristic",
      telemetry: {
        provider: "local-rules",
        model: "heuristic-v1",
        processingTimeMs: 4,
        promptTokens: null,
        completionTokens: null,
        totalTokens: null,
        attempts: 1,
        requestId: payload.requestId,
      },
    };
  }

  async prioritizeIssues(): Promise<never> {
    throw new Error("Not used in jobs test");
  }
}

describe("Day 30 — BullMQ Background Queues, Retries, Idempotency & DLQ", () => {
  const workspaceA = randomUUID();
  const workspaceB = randomUUID();
  const adminA = randomUUID();
  const devA = randomUUID();
  const adminB = randomUUID();

  let store: InMemoryDevTrackStore;
  let aiClient: FlakyStubAIClient;
  let jobQueue: InMemoryJobQueueService;
  let app: ReturnType<typeof createApp>;
  let projectAId: string;
  let projectBId: string;

  beforeEach(async () => {
    store = new InMemoryDevTrackStore();
    aiClient = new FlakyStubAIClient();
    jobQueue = new InMemoryJobQueueService();

    const projectRepository = new InMemoryProjectRepository(store);
    const issueRepository = new InMemoryIssueRepository(store);
    const commentRepository = new InMemoryCommentRepository(store);
    const embeddingRepository = new InMemoryIssueEmbeddingRepository(store);
    const notificationRepository = new InMemoryNotificationRepository(store);

    const handlers = createJobHandlers({
      aiClient,
      projectRepository,
      issueRepository,
      commentRepository,
      embeddingRepository,
      notificationRepository,
    });

    jobQueue.registerHandler(
      QUEUE_NAMES.AI_ISSUE_ANALYSIS,
      handlers[QUEUE_NAMES.AI_ISSUE_ANALYSIS],
    );
    jobQueue.registerHandler(
      QUEUE_NAMES.EMBEDDING_GENERATION,
      handlers[QUEUE_NAMES.EMBEDDING_GENERATION],
    );
    jobQueue.registerHandler(
      QUEUE_NAMES.DISCUSSION_SUMMARIZATION,
      handlers[QUEUE_NAMES.DISCUSSION_SUMMARIZATION],
    );
    jobQueue.registerHandler(
      QUEUE_NAMES.NOTIFICATION_DELIVERY,
      handlers[QUEUE_NAMES.NOTIFICATION_DELIVERY],
    );
    jobQueue.registerHandler(QUEUE_NAMES.WEEKLY_SUMMARIES, handlers[QUEUE_NAMES.WEEKLY_SUMMARIES]);

    store.seedWorkspace(workspaceA, [
      { userId: adminA, role: "ADMIN" },
      { userId: devA, role: "DEVELOPER" },
    ]);
    store.seedWorkspace(workspaceB, [{ userId: adminB, role: "ADMIN" }]);

    app = createApp({
      membershipResolver: new InMemoryWorkspaceMembershipResolver(store),
      projectRepository,
      issueRepository,
      commentRepository,
      embeddingRepository,
      notificationRepository,
      aiClient,
      jobQueue,
    });

    const pA = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/projects`)
      .set("Authorization", bearerFor(adminA))
      .send({ name: "Worker Core", key: "WRK" });
    projectAId = pA.body.data.id;

    const pB = await request(app)
      .post(`/api/v1/workspaces/${workspaceB}/projects`)
      .set("Authorization", bearerFor(adminB))
      .send({ name: "Other Tenant", key: "OTH" });
    projectBId = pB.body.data.id;
  });

  it("auto-enqueues embedding generation on issue create & supports async analysis, summary, notification, and weekly report jobs", async () => {
    const dueSoon = new Date(Date.now() + 4 * 60 * 60 * 1000).toISOString();

    const issueRes = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/issues`)
      .set("Authorization", bearerFor(adminA))
      .send({
        projectId: projectAId,
        title: "Queue worker disconnects under burst traffic",
        description: "BullMQ worker needs backoff tuning.",
        type: "BUG",
        status: "TODO",
        assigneeId: devA,
        dueDate: dueSoon,
      });
    expect(issueRes.status).toBe(201);
    const issueId = issueRes.body.data.id as string;

    await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/issues/${issueId}/comments`)
      .set("Authorization", bearerFor(devA))
      .send({ body: "Confirmed exponential backoff resolves transient spikes." });

    // Enqueue async AI draft, summary, notification delivery, and weekly report
    const analyzeEnqueue = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/jobs/ai/analyze`)
      .set("Authorization", bearerFor(devA))
      .send({ projectId: projectAId, description: "Async worker draft bug report for analysis." });
    expect(analyzeEnqueue.status).toBe(202);
    expect(analyzeEnqueue.body.data.status).toBe("queued");

    const sumEnqueue = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/jobs/ai/summarize`)
      .set("Authorization", bearerFor(devA))
      .send({ issueRef: issueId });
    expect(sumEnqueue.status).toBe(202);

    // DEVELOPER is blocked 403 from triggering workspace-wide deadline notification scan
    const devNotifRes = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/jobs/notifications/deadlines`)
      .set("Authorization", bearerFor(devA))
      .send({ withinHours: 24 });
    expect(devNotifRes.status).toBe(403);

    const notifEnqueue = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/jobs/notifications/deadlines`)
      .set("Authorization", bearerFor(adminA))
      .send({ withinHours: 24 });
    expect(notifEnqueue.status).toBe(202);

    // Idempotent weekly summary: second identical call deduplicates
    const weekly1 = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/jobs/reports/weekly`)
      .set("Authorization", bearerFor(devA))
      .send({ projectId: projectAId, weekKey: "2026-W51" });
    expect(weekly1.status).toBe(202);
    expect(weekly1.body.data.deduplicated).toBe(false);

    const weekly2 = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/jobs/reports/weekly`)
      .set("Authorization", bearerFor(devA))
      .send({ projectId: projectAId, weekKey: "2026-W51" });
    expect(weekly2.status).toBe(202);
    expect(weekly2.body.data.deduplicated).toBe(true);
    expect(weekly2.body.data.id).toBe(weekly1.body.data.id);

    // Process all background jobs
    await jobQueue.processAllPending();

    // Auto-enqueued embedding landed in vector store
    expect(store.issueEmbeddings.has(issueId)).toBe(true);

    // Notification worker generated deadline notification for devA
    expect(Array.from(store.notifications.values()).some((n) => n.userId === devA)).toBe(true);

    // Job status inspection returns completed result
    const pollRes = await request(app)
      .get(
        `/api/v1/workspaces/${workspaceA}/jobs/${QUEUE_NAMES.WEEKLY_SUMMARIES}/${weekly1.body.data.id}`,
      )
      .set("Authorization", bearerFor(devA));
    expect(pollRes.status).toBe(200);
    expect(pollRes.body.data.status).toBe("completed");
    expect(pollRes.body.data.result.weekKey).toBe("2026-W51");

    // Tenant isolation: Workspace B cannot inspect Workspace A's job by ID
    const crossPoll = await request(app)
      .get(
        `/api/v1/workspaces/${workspaceB}/jobs/${QUEUE_NAMES.WEEKLY_SUMMARIES}/${weekly1.body.data.id}`,
      )
      .set("Authorization", bearerFor(adminB));
    expect(crossPoll.status).toBe(404);

    // Foreign projectId is rejected 404 before queueing
    const foreignProjectEnqueue = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/jobs/ai/analyze`)
      .set("Authorization", bearerFor(adminA))
      .send({ projectId: projectBId, description: "Attempt cross workspace job." });
    expect(foreignProjectEnqueue.status).toBe(404);
  });

  it("retries transient errors up to 3 attempts and forwards permanent failures to Dead-Letter Queue", async () => {
    // Succeeds on 3rd attempt after 2 transient errors
    aiClient.failRemaining = 2;
    const retryEnqueue = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/jobs/ai/analyze`)
      .set("Authorization", bearerFor(adminA))
      .send({
        description: "Job that experiences two transient upstream errors before succeeding.",
        idempotencyKey: "retry_test_key_1",
      });
    expect(retryEnqueue.status).toBe(202);

    await jobQueue.processAllPending();
    const retryStatus = await request(app)
      .get(
        `/api/v1/workspaces/${workspaceA}/jobs/${QUEUE_NAMES.AI_ISSUE_ANALYSIS}/${retryEnqueue.body.data.id}`,
      )
      .set("Authorization", bearerFor(adminA));
    expect(retryStatus.status).toBe(200);
    expect(retryStatus.body.data.status).toBe("completed");
    expect(retryStatus.body.data.attemptsMade).toBe(3);

    // Permanent failure exhausts all 3 attempts -> routed to Dead-Letter Queue
    aiClient.alwaysFail = true;
    const dlqEnqueue = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/jobs/ai/analyze`)
      .set("Authorization", bearerFor(adminA))
      .send({
        description: "Job that persistently fails upstream LLM provider.",
        idempotencyKey: "dlq_test_key_1",
      });
    expect(dlqEnqueue.status).toBe(202);

    await jobQueue.processAllPending();

    const listRes = await request(app)
      .get(`/api/v1/workspaces/${workspaceA}/jobs`)
      .set("Authorization", bearerFor(adminA));
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.deadLetters).toHaveLength(1);
    expect(listRes.body.data.deadLetters[0]?.originalJobId).toBe("dlq_test_key_1");
    expect(listRes.body.data.deadLetters[0]?.attemptsMade).toBe(3);
  });
});
