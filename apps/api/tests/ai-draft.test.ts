import { createHash, randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "@jest/globals";
import { API_ERROR_CODES } from "@devtrack/shared";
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
import { AppError } from "../src/utils/errors.js";
import {
  bearerFor,
  InMemoryCommentRepository,
  InMemoryDevTrackStore,
  InMemoryIssueEmbeddingRepository,
  InMemoryIssueRepository,
  InMemoryProjectRepository,
  InMemoryWorkspaceMembershipResolver,
} from "./helpers/in-memory-repositories.js";

function testSemanticVector(text: string): number[] {
  const lower = text.toLowerCase();
  const isAuth = /login|sign in|password|credentials|auth/.test(lower);
  const isDocker = /docker|redis|container|compose/.test(lower);
  return [isAuth ? 0.98 : 0.05, isDocker ? 0.98 : 0.05, 0.1];
}

class StubAIServiceClient implements AIServiceClient {
  public readonly calls: AnalyzeIssueGatewayPayload[] = [];
  public readonly categorizeCalls: CategorizeIssueGatewayPayload[] = [];
  public readonly embedCalls: EmbedTextsGatewayPayload[] = [];
  public readonly summarizeCalls: SummarizeDiscussionGatewayPayload[] = [];
  public readonly assistantCalls: ProjectAssistantGatewayPayload[] = [];
  public nextError: AppError | null = null;

  async analyzeIssue(payload: AnalyzeIssueGatewayPayload): Promise<AnalyzeIssueGatewayResult> {
    this.calls.push(payload);
    if (this.nextError) {
      throw this.nextError;
    }

    return {
      draft: {
        title: "Avatar upload fails above 5 MB",
        description:
          "Large avatar uploads trigger intermittent 500 timeouts during request parsing.",
        type: "BUG",
        category: "BACKEND",
        severity: "HIGH",
        priority: "HIGH",
        reproductionSteps: [
          "Open account settings",
          "Select an image larger than 5 MB",
          "Observe request failure",
        ],
        expectedBehavior: "Uploads cleanly or rejects oversized payloads cleanly.",
        actualBehavior: "Worker times out or crashes.",
        reasoning: "Multipart file upload issue affecting backend request handling.",
        confidence: 0.91,
      },
      telemetry: {
        provider: "gemini",
        model: "gemini-2.5-flash",
        processingTimeMs: 245.5,
        promptTokens: 120,
        completionTokens: 88,
        totalTokens: 208,
        attempts: 1,
        requestId: payload.requestId,
      },
    };
  }

  async categorizeIssue(
    payload: CategorizeIssueGatewayPayload,
  ): Promise<CategorizeIssueGatewayResult> {
    this.categorizeCalls.push(payload);
    if (this.nextError) {
      throw this.nextError;
    }

    return {
      prediction: {
        category: "AUTHENTICATION",
        confidence: 0.93,
        secondaryCategory: "SECURITY",
        matchedSignals: ["jwt/token", "http-401"],
        reasoning: "Refresh cookie expiry handling points primarily to AUTHENTICATION.",
      },
      method: "llm",
      telemetry: {
        provider: "gemini",
        model: "gemini-2.5-flash",
        processingTimeMs: 112.4,
        promptTokens: 80,
        completionTokens: 34,
        totalTokens: 114,
        attempts: 1,
        requestId: payload.requestId,
      },
    };
  }

  async generateEmbeddings(payload: EmbedTextsGatewayPayload): Promise<EmbedTextsGatewayResult> {
    this.embedCalls.push(payload);
    if (this.nextError) {
      throw this.nextError;
    }

    return {
      items: payload.texts.map((text, index) => ({
        index,
        contentHash: createHash("sha256").update(text).digest("hex"),
        embedding: testSemanticVector(text),
      })),
      dimensions: 3,
      model: "local-semantic-hash-v1",
      method: "local",
      telemetry: {
        provider: "local-hash",
        model: "local-semantic-hash-v1",
        processingTimeMs: 3.1,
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
      explanations: payload.candidates.map((candidate) => ({
        issueId: candidate.issueId,
        explanation: `High semantic overlap (${Math.round(candidate.similarityScore * 100)}%) with ${candidate.key}.`,
        overlapAreas: ["authentication", "credentials"],
        recommendedAction: "REVIEW_POSSIBLE_DUPLICATE",
      })),
      method: "heuristic",
      telemetry: {
        provider: "local-rules",
        model: "heuristic-v1",
        processingTimeMs: 1.8,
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
    this.summarizeCalls.push(payload);
    if (this.nextError) {
      throw this.nextError;
    }

    return {
      summary: {
        mainProblem: `${payload.issueKey}: ${payload.title}`,
        importantFindings: payload.comments.map((c) => `${c.authorName}: ${c.body}`),
        decisions: ["Switch upload flow to signed URLs."],
        outstandingQuestions: ["Should the cap stay at 15 MB?"],
        suggestedNextActions: ["Update attachment upload middleware."],
      },
      commentCount: payload.comments.length,
      method: "llm",
      telemetry: {
        provider: "gemini",
        model: "gemini-2.5-flash",
        processingTimeMs: 140.2,
        promptTokens: 150,
        completionTokens: 64,
        totalTokens: 214,
        attempts: 1,
        requestId: payload.requestId,
      },
    };
  }

  async askProjectAssistant(
    payload: ProjectAssistantGatewayPayload,
  ): Promise<ProjectAssistantGatewayResult> {
    this.assistantCalls.push(payload);
    if (this.nextError) {
      throw this.nextError;
    }

    return {
      response: {
        answer: `${payload.context.scopeLabel} has ${payload.context.openIssues} open issue(s) and ${payload.context.overdueIssuesCount} overdue.`,
        verifiedFacts: [
          `Total issues: ${payload.context.totalIssues}`,
          `Overdue issues: ${payload.context.overdueIssuesCount}`,
        ],
        recommendations: ["Prioritize overdue URGENT issues first."],
        referencedIssues: payload.context.urgentIssues.map((i) => i.key),
        groundingNote: `Grounded in ${payload.context.totalIssues} active issues.`,
      },
      method: "llm",
      telemetry: {
        provider: "gemini",
        model: "gemini-2.5-flash",
        processingTimeMs: 185.0,
        promptTokens: 190,
        completionTokens: 78,
        totalTokens: 268,
        attempts: 1,
        requestId: payload.requestId,
      },
    };
  }

  async prioritizeIssues(): Promise<never> {
    throw new Error("Tested in prioritization.test.ts");
  }
}

describe("Express AI Gateway (/api/v1/workspaces/:workspaceId/ai/issues/draft)", () => {
  const workspaceA = randomUUID();
  const workspaceB = randomUUID();
  const devId = randomUUID();
  const outsiderId = randomUUID();

  let store: InMemoryDevTrackStore;
  let aiClient: StubAIServiceClient;
  let app: ReturnType<typeof createApp>;
  let projectAId: string;
  let projectBId: string;

  beforeEach(async () => {
    store = new InMemoryDevTrackStore();
    aiClient = new StubAIServiceClient();

    store.seedWorkspace(workspaceA, [{ userId: devId, role: "DEVELOPER" }]);
    store.seedWorkspace(workspaceB, [{ userId: outsiderId, role: "ADMIN" }]);

    app = createApp({
      membershipResolver: new InMemoryWorkspaceMembershipResolver(store),
      projectRepository: new InMemoryProjectRepository(store),
      issueRepository: new InMemoryIssueRepository(store),
      commentRepository: new InMemoryCommentRepository(store),
      embeddingRepository: new InMemoryIssueEmbeddingRepository(store),
      aiClient,
    });

    // Seed projects with admin context
    store.seedWorkspace(workspaceA, [{ userId: devId, role: "ADMIN" }]);
    const pA = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/projects`)
      .set("Authorization", bearerFor(devId))
      .send({ name: "Platform Core", key: "DEV" });
    projectAId = pA.body.data.id;

    // Downgrade devId back to DEVELOPER to verify DEVELOPER can invoke AI draft generation
    store.seedWorkspace(workspaceA, [{ userId: devId, role: "DEVELOPER" }]);

    const pB = await request(app)
      .post(`/api/v1/workspaces/${workspaceB}/projects`)
      .set("Authorization", bearerFor(outsiderId))
      .send({ name: "Secret External", key: "SEC" });
    projectBId = pB.body.data.id;
  });

  it("generates a structured draft without auto-saving, then saves aiCategory upon human approval", async () => {
    const draftRes = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/ai/issues/draft`)
      .set("Authorization", bearerFor(devId))
      .send({
        projectId: projectAId,
        description: "The application crashes whenever users upload a 6MB profile picture.",
        additionalContext: "Production Chrome 131",
      });

    expect(draftRes.status).toBe(200);
    expect(draftRes.body.data.draft.category).toBe("BACKEND");
    expect(draftRes.body.data.telemetry.totalTokens).toBe(208);

    // Express forwarded authorized projectName and never persisted an unreviewed issue
    expect(aiClient.calls).toHaveLength(1);
    expect(aiClient.calls[0]?.projectName).toBe("DEV — Platform Core");
    expect(store.issues.size).toBe(0);

    // Human reviews and saves approved draft with aiCategory
    const saveRes = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/issues`)
      .set("Authorization", bearerFor(devId))
      .send({
        projectId: projectAId,
        title: draftRes.body.data.draft.title,
        description: draftRes.body.data.draft.description,
        type: draftRes.body.data.draft.type,
        status: "TODO",
        priority: draftRes.body.data.draft.priority,
        severity: draftRes.body.data.draft.severity,
        aiCategory: draftRes.body.data.draft.category,
        labels: ["backend"],
      });

    expect(saveRes.status).toBe(201);
    expect(saveRes.body.data.aiCategory).toBe("BACKEND");
    expect(store.issues.size).toBe(1);
  });

  it("enforces workspace isolation, project ownership before AI call, and propagates upstream errors safely", async () => {
    // Non-member cannot invoke AI endpoint
    const outsiderRes = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/ai/issues/draft`)
      .set("Authorization", bearerFor(outsiderId))
      .send({ description: "Attempt to probe workspace A AI assistant." });
    expect(outsiderRes.status).toBe(403);
    expect(outsiderRes.body.error.code).toBe(API_ERROR_CODES.FORBIDDEN_NOT_WORKSPACE_MEMBER);
    expect(aiClient.calls).toHaveLength(0);

    // Cross-workspace projectId must fail 404 before calling FastAPI
    const crossProjRes = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/ai/issues/draft`)
      .set("Authorization", bearerFor(devId))
      .send({
        projectId: projectBId,
        description: "Attempt to inject workspace B project name into prompt.",
      });
    expect(crossProjRes.status).toBe(404);
    expect(aiClient.calls).toHaveLength(0);

    // Clean propagation when AI provider is unconfigured/unavailable
    aiClient.nextError = new AppError(
      "LLM_API_KEY is not configured on the AI service",
      503,
      API_ERROR_CODES.INTERNAL_SERVER_ERROR,
    );

    const unconfiguredRes = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/ai/issues/draft`)
      .set("Authorization", bearerFor(devId))
      .send({ description: "Workers time out when syncing metrics." });
    expect(unconfiguredRes.status).toBe(503);
    expect(unconfiguredRes.body.error.message).toContain("LLM_API_KEY");
  });

  it("categorizes issues with workspace isolation and lets users confirm category updates", async () => {
    // Outsider blocked 403 before calling AI service
    const outsiderCat = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/ai/issues/categorize`)
      .set("Authorization", bearerFor(outsiderId))
      .send({ title: "JWT cookie rotation fails on refresh" });
    expect(outsiderCat.status).toBe(403);
    expect(aiClient.categorizeCalls).toHaveLength(0);

    // Cross-workspace projectId blocked 404 before calling AI service
    const crossProjCat = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/ai/issues/categorize`)
      .set("Authorization", bearerFor(devId))
      .send({
        projectId: projectBId,
        title: "JWT cookie rotation fails on refresh",
      });
    expect(crossProjCat.status).toBe(404);
    expect(aiClient.categorizeCalls).toHaveLength(0);

    // Authorized categorization forwards authorized projectName and does not auto-mutate issues
    const catRes = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/ai/issues/categorize`)
      .set("Authorization", bearerFor(devId))
      .send({
        projectId: projectAId,
        title: "JWT refresh token cookie expires on page reload",
        description: "Users get HTTP 401 after silent refresh attempt.",
        issueType: "BUG",
        labels: ["auth"],
      });
    expect(catRes.status).toBe(200);
    expect(catRes.body.data.prediction.category).toBe("AUTHENTICATION");
    expect(catRes.body.data.prediction.secondaryCategory).toBe("SECURITY");
    expect(aiClient.categorizeCalls[0]?.projectName).toBe("DEV — Platform Core");
  });

  it("detects semantic duplicates within workspace only, skips stale-free re-embeds, and never auto-merges", async () => {
    const authIssueRes = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/issues`)
      .set("Authorization", bearerFor(devId))
      .send({
        projectId: projectAId,
        title: "Login fails when the user enters a correct password",
        description: "Auth form rejects valid password.",
        type: "BUG",
        status: "TODO",
      });
    const authIssueId = authIssueRes.body.data.id as string;

    await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/issues`)
      .set("Authorization", bearerFor(devId))
      .send({
        projectId: projectAId,
        title: "Docker Compose Redis healthcheck fails",
        description: "Container networking port mismatch.",
        type: "BUG",
        status: "TODO",
      });

    // Confidential issue in workspace B with identical auth wording must NEVER leak
    await request(app)
      .post(`/api/v1/workspaces/${workspaceB}/issues`)
      .set("Authorization", bearerFor(outsiderId))
      .send({
        projectId: projectBId,
        title: "Secret workspace B login password failure",
        description: "Valid credentials fail in workspace B.",
        type: "BUG",
        status: "TODO",
      });

    // Explicit single-issue embedding works
    const embedOneRes = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/ai/issues/${authIssueId}/embed`)
      .set("Authorization", bearerFor(devId));
    expect(embedOneRes.status).toBe(200);
    expect(embedOneRes.body.data.issueId).toBe(authIssueId);

    // Outsider blocked 403 and cross-workspace projectId blocked 404
    const outsiderDup = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/ai/issues/duplicates`)
      .set("Authorization", bearerFor(outsiderId))
      .send({ title: "Users unable to sign in with valid credentials" });
    expect(outsiderDup.status).toBe(403);

    const crossProjDup = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/ai/issues/duplicates`)
      .set("Authorization", bearerFor(devId))
      .send({
        projectId: projectBId,
        title: "Users unable to sign in with valid credentials",
      });
    expect(crossProjDup.status).toBe(404);

    // First scan indexes the remaining unembedded workspace A issue and matches only auth issue
    const scanRes = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/ai/issues/duplicates`)
      .set("Authorization", bearerFor(devId))
      .send({
        title: "Users are unable to sign in even with valid credentials",
        description: "Authentication returns error even on valid password.",
        threshold: 0.72,
      });

    expect(scanRes.status).toBe(200);
    expect(scanRes.body.data.scannedCount).toBe(2);
    expect(scanRes.body.data.indexedNowCount).toBe(1);
    expect(scanRes.body.data.matches).toHaveLength(1);
    expect(scanRes.body.data.matches[0]?.issueId).toBe(authIssueId);
    expect(scanRes.body.data.matches[0]?.recommendedAction).toBe("REVIEW_POSSIBLE_DUPLICATE");
    expect(store.issues.size).toBe(3); // Never auto-deletes or merges

    // Second scan reuses stored embeddings (0 re-embedded) and excludeIssueId hides self
    const selfScanRes = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/ai/issues/duplicates`)
      .set("Authorization", bearerFor(devId))
      .send({
        excludeIssueId: authIssueId,
        title: "Login fails when the user enters a correct password",
        threshold: 0.72,
      });
    expect(selfScanRes.status).toBe(200);
    expect(selfScanRes.body.data.indexedNowCount).toBe(0);
    expect(selfScanRes.body.data.matches).toHaveLength(0);
  });

  it("summarizes authorized issue discussions from DB comments and enforces workspace isolation", async () => {
    const issueRes = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/issues`)
      .set("Authorization", bearerFor(devId))
      .send({
        projectId: projectAId,
        title: "Large attachment uploads time out",
        description: "Happens intermittently on 8 MB files.",
        type: "BUG",
        status: "IN_PROGRESS",
      });
    const issueKey = issueRes.body.data.key as string;

    // Issue with zero comments rejects cleanly before calling AI service
    const emptyRes = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/ai/issues/${issueKey}/summarize`)
      .set("Authorization", bearerFor(devId))
      .send({});
    expect(emptyRes.status).toBe(400);
    expect(aiClient.summarizeCalls).toHaveLength(0);

    // Add two comments in workspace A
    await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/issues/${issueKey}/comments`)
      .set("Authorization", bearerFor(devId))
      .send({ body: "Found stream parser exhausting heap memory." });

    await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/issues/${issueKey}/comments`)
      .set("Authorization", bearerFor(devId))
      .send({ body: "Agreed to migrate to S3 signed URLs." });

    // Non-member in workspace B is blocked 403 and cross-workspace lookup fails 404
    const outsiderRes = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/ai/issues/${issueKey}/summarize`)
      .set("Authorization", bearerFor(outsiderId))
      .send({});
    expect(outsiderRes.status).toBe(403);

    const crossWsRes = await request(app)
      .post(`/api/v1/workspaces/${workspaceB}/ai/issues/${issueKey}/summarize`)
      .set("Authorization", bearerFor(outsiderId))
      .send({});
    expect(crossWsRes.status).toBe(404);
    expect(aiClient.summarizeCalls).toHaveLength(0);

    // Authorized member receives structured discussion summary grounded in backend comments
    const sumRes = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/ai/issues/${issueKey}/summarize`)
      .set("Authorization", bearerFor(devId))
      .send({});
    expect(sumRes.status).toBe(200);
    expect(sumRes.body.data.commentCount).toBe(2);
    expect(sumRes.body.data.summary.decisions).toContain("Switch upload flow to signed URLs.");
    expect(aiClient.summarizeCalls[0]?.comments).toHaveLength(2);
    expect(aiClient.summarizeCalls[0]?.comments[0]?.body).toContain("stream parser");
  });

  it("answers project assistant questions using strictly authorized workspace data only", async () => {
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

    await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/issues`)
      .set("Authorization", bearerFor(devId))
      .send({
        projectId: projectAId,
        title: "Urgent auth token failure",
        type: "BUG",
        status: "IN_PROGRESS",
        priority: "URGENT",
        severity: "CRITICAL",
        dueDate: yesterday,
      });

    await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/issues`)
      .set("Authorization", bearerFor(devId))
      .send({
        projectId: projectAId,
        title: "Completed cleanup task",
        type: "TASK",
        status: "DONE",
      });

    // Confidential overdue issue in workspace B must never appear in workspace A snapshot
    await request(app)
      .post(`/api/v1/workspaces/${workspaceB}/issues`)
      .set("Authorization", bearerFor(outsiderId))
      .send({
        projectId: projectBId,
        title: "Confidential Workspace B overdue item",
        type: "BUG",
        status: "TODO",
        priority: "URGENT",
        dueDate: yesterday,
      });

    // Outsider blocked 403 and cross-workspace projectId blocked 404 before calling AI
    const outsiderAsk = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/ai/assistant`)
      .set("Authorization", bearerFor(outsiderId))
      .send({ question: "Which issues are overdue?" });
    expect(outsiderAsk.status).toBe(403);

    const crossProjAsk = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/ai/assistant`)
      .set("Authorization", bearerFor(devId))
      .send({
        projectId: projectBId,
        question: "Summarize project status.",
      });
    expect(crossProjAsk.status).toBe(404);
    expect(aiClient.assistantCalls).toHaveLength(0);

    // Authorized request builds real grounded stats for workspace A only
    const askRes = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/ai/assistant`)
      .set("Authorization", bearerFor(devId))
      .send({
        projectId: projectAId,
        question: "Which issues are most urgent and overdue?",
      });

    expect(askRes.status).toBe(200);
    expect(askRes.body.data.snapshot.totalIssues).toBe(2);
    expect(askRes.body.data.snapshot.openIssues).toBe(1);
    expect(askRes.body.data.snapshot.completedIssues).toBe(1);
    expect(askRes.body.data.snapshot.overdueIssuesCount).toBe(1);
    expect(askRes.body.data.response.recommendations).toHaveLength(1);
    expect(
      aiClient.assistantCalls[0]?.context.urgentIssues.every((i) => !i.key.startsWith("SEC-")),
    ).toBe(true);
  });
});
