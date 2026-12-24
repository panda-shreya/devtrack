import {
  API_ERROR_CODES,
  type IssueCategory,
  type IssuePriority,
  type IssueSeverity,
  type IssueType,
} from "@devtrack/shared";
import { env } from "../../config/env.js";
import { AppError } from "../../utils/errors.js";
import type { ProjectContextSnapshotRecord } from "./project-context.js";

export interface AnalyzeIssueGatewayPayload {
  description: string;
  projectName?: string | undefined;
  additionalContext?: string | undefined;
  requestId: string;
}

export interface AnalyzedIssueDraftRecord {
  title: string;
  description: string;
  type: IssueType;
  category: IssueCategory;
  severity: IssueSeverity;
  priority: IssuePriority;
  reproductionSteps: string[];
  expectedBehavior: string;
  actualBehavior: string;
  reasoning: string;
  confidence: number;
}

export interface AITelemetryRecord {
  provider: string;
  model: string;
  processingTimeMs: number;
  promptTokens: number | null;
  completionTokens: number | null;
  totalTokens: number | null;
  attempts: number;
  requestId: string;
}

export interface AnalyzeIssueGatewayResult {
  draft: AnalyzedIssueDraftRecord;
  telemetry: AITelemetryRecord;
}

export type CategorizeMode = "auto" | "llm" | "heuristic";

export interface CategorizeIssueGatewayPayload {
  title: string;
  description: string;
  issueType?: IssueType | undefined;
  labels?: string[] | undefined;
  projectName?: string | undefined;
  mode?: CategorizeMode | undefined;
  requestId: string;
}

export interface CategorizePredictionRecord {
  category: IssueCategory;
  confidence: number;
  secondaryCategory: IssueCategory | null;
  matchedSignals: string[];
  reasoning: string;
}

export interface CategorizeIssueGatewayResult {
  prediction: CategorizePredictionRecord;
  method: "llm" | "heuristic";
  telemetry: AITelemetryRecord;
}

export type EmbeddingMode = "auto" | "llm" | "local";

export interface EmbedTextsGatewayPayload {
  texts: string[];
  mode?: EmbeddingMode | undefined;
  requestId: string;
}

export interface EmbeddedItemRecord {
  index: number;
  contentHash: string;
  embedding: number[];
}

export interface EmbedTextsGatewayResult {
  items: EmbeddedItemRecord[];
  dimensions: number;
  model: string;
  method: "llm" | "local";
  telemetry: AITelemetryRecord;
}

export interface DuplicateCandidateExplainInput {
  issueId: string;
  key: string;
  title: string;
  description: string;
  status: string;
  similarityScore: number;
}

export interface ExplainDuplicatesGatewayPayload {
  queryTitle: string;
  queryDescription: string;
  candidates: DuplicateCandidateExplainInput[];
  mode?: "auto" | "llm" | "heuristic" | undefined;
  requestId: string;
}

export interface DuplicateExplanationRecord {
  issueId: string;
  explanation: string;
  overlapAreas: string[];
  recommendedAction: "REVIEW_POSSIBLE_DUPLICATE" | "LIKELY_RELATED" | "LIKELY_DISTINCT";
}

export interface ExplainDuplicatesGatewayResult {
  explanations: DuplicateExplanationRecord[];
  method: "llm" | "heuristic";
  telemetry: AITelemetryRecord;
}

export interface DiscussionCommentGatewayInput {
  authorName: string;
  body: string;
  createdAt: string;
}

export interface SummarizeDiscussionGatewayPayload {
  issueKey: string;
  title: string;
  description: string;
  status: string;
  priority: string;
  comments: DiscussionCommentGatewayInput[];
  mode?: "auto" | "llm" | "heuristic" | undefined;
  requestId: string;
}

export interface DiscussionSummaryRecord {
  mainProblem: string;
  importantFindings: string[];
  decisions: string[];
  outstandingQuestions: string[];
  suggestedNextActions: string[];
}

export interface SummarizeDiscussionGatewayResult {
  summary: DiscussionSummaryRecord;
  commentCount: number;
  method: "llm" | "heuristic";
  telemetry: AITelemetryRecord;
}

export interface ProjectAssistantGatewayPayload {
  question: string;
  context: ProjectContextSnapshotRecord;
  mode?: "auto" | "llm" | "heuristic" | undefined;
  requestId: string;
}

export interface ProjectAssistantAnswerRecord {
  answer: string;
  verifiedFacts: string[];
  recommendations: string[];
  referencedIssues: string[];
  groundingNote: string;
}

export interface ProjectAssistantGatewayResult {
  response: ProjectAssistantAnswerRecord;
  method: "llm" | "heuristic";
  telemetry: AITelemetryRecord;
}

export type ProjectImportanceLevel = "CRITICAL" | "HIGH" | "STANDARD";

export interface PrioritizeCandidateGatewayInput {
  issueId: string;
  key: string;
  title: string;
  description: string;
  type: string;
  status: string;
  currentPriority: IssuePriority;
  severity: string;
  category: string | null;
  dueDate: string | null;
  daysUntilDue: number | null;
  isOverdue: boolean;
  isBlocked: boolean;
  blockingCount: number;
  dependencies: string[];
  affectedUsersCount: number | null;
  projectKey: string;
  projectName: string;
  projectImportance: ProjectImportanceLevel;
  assigneeName: string | null;
  assigneeOpenIssuesCount: number | null;
}

export interface PrioritizeDeveloperLoadInput {
  developerName: string;
  openIssues: number;
}

export interface PrioritizeIssuesGatewayPayload {
  scopeLabel: string;
  issues: PrioritizeCandidateGatewayInput[];
  availableDevelopers: PrioritizeDeveloperLoadInput[];
  mode?: "auto" | "llm" | "heuristic" | undefined;
  requestId: string;
}

export interface PrioritizationRecommendationRecord {
  issueId: string;
  key: string;
  currentPriority: IssuePriority;
  recommendedPriority: IssuePriority;
  priorityChanged: boolean;
  urgencyScore: number;
  reasons: string[];
  suggestedAction: string;
  suggestedAssignee: string | null;
  requiresReview: boolean;
}

export interface PrioritizeIssuesGatewayResult {
  recommendations: PrioritizationRecommendationRecord[];
  method: "llm" | "heuristic";
  telemetry: AITelemetryRecord;
  advisoryNote: string;
}

export interface AIServiceClient {
  analyzeIssue(payload: AnalyzeIssueGatewayPayload): Promise<AnalyzeIssueGatewayResult>;
  categorizeIssue(payload: CategorizeIssueGatewayPayload): Promise<CategorizeIssueGatewayResult>;
  generateEmbeddings(payload: EmbedTextsGatewayPayload): Promise<EmbedTextsGatewayResult>;
  explainDuplicates(
    payload: ExplainDuplicatesGatewayPayload,
  ): Promise<ExplainDuplicatesGatewayResult>;
  summarizeDiscussion(
    payload: SummarizeDiscussionGatewayPayload,
  ): Promise<SummarizeDiscussionGatewayResult>;
  askProjectAssistant(
    payload: ProjectAssistantGatewayPayload,
  ): Promise<ProjectAssistantGatewayResult>;
  prioritizeIssues(payload: PrioritizeIssuesGatewayPayload): Promise<PrioritizeIssuesGatewayResult>;
}

interface FastApiSuccessEnvelope<T> {
  success: true;
  data: T;
  meta?: { requestId?: string };
}

interface FastApiErrorEnvelope {
  success?: false;
  error?: {
    code?: string;
    message?: string;
  };
}

export class HttpAIServiceClient implements AIServiceClient {
  async analyzeIssue(payload: AnalyzeIssueGatewayPayload): Promise<AnalyzeIssueGatewayResult> {
    return this.postToAiService<AnalyzeIssueGatewayResult>(
      "/api/v1/ai/analyze",
      payload.requestId,
      {
        description: payload.description,
        ...(payload.projectName ? { projectName: payload.projectName } : {}),
        ...(payload.additionalContext ? { additionalContext: payload.additionalContext } : {}),
      },
    );
  }

  async categorizeIssue(
    payload: CategorizeIssueGatewayPayload,
  ): Promise<CategorizeIssueGatewayResult> {
    return this.postToAiService<CategorizeIssueGatewayResult>(
      "/api/v1/ai/categorize",
      payload.requestId,
      {
        title: payload.title,
        description: payload.description,
        ...(payload.issueType ? { issueType: payload.issueType } : {}),
        ...(payload.labels && payload.labels.length > 0 ? { labels: payload.labels } : {}),
        ...(payload.projectName ? { projectName: payload.projectName } : {}),
        ...(payload.mode ? { mode: payload.mode } : {}),
      },
    );
  }

  async generateEmbeddings(payload: EmbedTextsGatewayPayload): Promise<EmbedTextsGatewayResult> {
    return this.postToAiService<EmbedTextsGatewayResult>(
      "/api/v1/ai/embeddings",
      payload.requestId,
      {
        texts: payload.texts,
        ...(payload.mode ? { mode: payload.mode } : {}),
      },
    );
  }

  async explainDuplicates(
    payload: ExplainDuplicatesGatewayPayload,
  ): Promise<ExplainDuplicatesGatewayResult> {
    return this.postToAiService<ExplainDuplicatesGatewayResult>(
      "/api/v1/ai/duplicates/explain",
      payload.requestId,
      {
        queryTitle: payload.queryTitle,
        queryDescription: payload.queryDescription,
        candidates: payload.candidates,
        ...(payload.mode ? { mode: payload.mode } : {}),
      },
    );
  }

  async summarizeDiscussion(
    payload: SummarizeDiscussionGatewayPayload,
  ): Promise<SummarizeDiscussionGatewayResult> {
    return this.postToAiService<SummarizeDiscussionGatewayResult>(
      "/api/v1/ai/summarize",
      payload.requestId,
      {
        issueKey: payload.issueKey,
        title: payload.title,
        description: payload.description,
        status: payload.status,
        priority: payload.priority,
        comments: payload.comments,
        ...(payload.mode ? { mode: payload.mode } : {}),
      },
    );
  }

  async askProjectAssistant(
    payload: ProjectAssistantGatewayPayload,
  ): Promise<ProjectAssistantGatewayResult> {
    return this.postToAiService<ProjectAssistantGatewayResult>(
      "/api/v1/ai/assistant",
      payload.requestId,
      {
        question: payload.question,
        context: payload.context,
        ...(payload.mode ? { mode: payload.mode } : {}),
      },
    );
  }

  async prioritizeIssues(
    payload: PrioritizeIssuesGatewayPayload,
  ): Promise<PrioritizeIssuesGatewayResult> {
    return this.postToAiService<PrioritizeIssuesGatewayResult>(
      "/api/v1/ai/prioritize",
      payload.requestId,
      {
        scopeLabel: payload.scopeLabel,
        issues: payload.issues,
        availableDevelopers: payload.availableDevelopers,
        ...(payload.mode ? { mode: payload.mode } : {}),
      },
    );
  }

  private async postToAiService<TResult>(
    path: string,
    requestId: string,
    body: Record<string, unknown>,
  ): Promise<TResult> {
    const baseUrl = env.AI_SERVICE_URL.replace(/\/+$/, "");
    const endpoint = `${baseUrl}${path}`;

    let response: Response;
    try {
      response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-AI-Service-Secret": env.aiServiceSecret,
          "X-Request-Id": requestId,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(env.AI_REQUEST_TIMEOUT_MS),
      });
    } catch (error) {
      if (error instanceof DOMException && error.name === "TimeoutError") {
        throw new AppError(
          "AI request timed out. Please retry with a shorter description.",
          504,
          API_ERROR_CODES.INTERNAL_SERVER_ERROR,
        );
      }
      throw new AppError(
        "AI service is currently unavailable. Ensure services/ai is running.",
        503,
        API_ERROR_CODES.INTERNAL_SERVER_ERROR,
      );
    }

    if (!response.ok) {
      let errBody: FastApiErrorEnvelope | null = null;
      try {
        errBody = (await response.json()) as FastApiErrorEnvelope;
      } catch {
        errBody = null;
      }

      const upstreamMessage =
        errBody?.error?.message || `AI service responded with HTTP ${response.status}`;

      const mappedStatus =
        response.status === 429
          ? 429
          : response.status === 503 || response.status === 504 || response.status === 502
            ? response.status
            : response.status === 422 || response.status === 400
              ? 400
              : 502;

      throw new AppError(
        upstreamMessage,
        mappedStatus,
        mappedStatus === 400
          ? API_ERROR_CODES.VALIDATION_ERROR
          : API_ERROR_CODES.INTERNAL_SERVER_ERROR,
      );
    }

    const parsed = (await response.json()) as FastApiSuccessEnvelope<TResult>;
    return parsed.data;
  }
}
