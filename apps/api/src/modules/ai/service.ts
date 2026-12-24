import { createHash } from "node:crypto";
import type { IssuePriority, IssueStatus, IssueType } from "@devtrack/shared";
import { NoopCacheStore, type CacheStore } from "../../utils/cache.js";
import { CACHE_TTL_SECONDS, cacheKeys } from "../../utils/cache-keys.js";
import { NotFoundError, ValidationError } from "../../utils/errors.js";
import type { CommentRepository } from "../comments/repository.js";
import type { IssueRepository } from "../issues/repository.js";
import type { ProjectRepository } from "../projects/repository.js";
import type {
  AIServiceClient,
  AnalyzeIssueGatewayResult,
  CategorizeIssueGatewayResult,
  EmbeddingMode,
  PrioritizationRecommendationRecord,
  PrioritizeCandidateGatewayInput,
  PrioritizeDeveloperLoadInput,
  PrioritizeIssuesGatewayResult,
  ProjectAssistantGatewayResult,
  ProjectImportanceLevel,
  SummarizeDiscussionGatewayResult,
} from "./client.js";
import type { IndexableIssueRecord, IssueEmbeddingRepository } from "./embedding-repository.js";
import {
  buildAuthorizedProjectContextSnapshot,
  type ProjectContextSnapshotRecord,
} from "./project-context.js";
import type {
  CategorizeIssueBody,
  FindDuplicatesBody,
  GenerateIssueDraftBody,
  PrioritizeIssuesBody,
  ProjectAssistantBody,
} from "./validator.js";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface DuplicateIssueMatchRecord {
  issueId: string;
  projectId: string;
  key: string;
  title: string;
  status: IssueStatus;
  priority: IssuePriority;
  type: IssueType;
  similarityScore: number;
  explanation: string;
  overlapAreas: string[];
  recommendedAction: "REVIEW_POSSIBLE_DUPLICATE" | "LIKELY_RELATED" | "LIKELY_DISTINCT";
}

export interface FindDuplicatesResult {
  matches: DuplicateIssueMatchRecord[];
  threshold: number;
  scannedCount: number;
  indexedNowCount: number;
  embeddingMethod: "llm" | "local";
  embeddingModel: string;
}

export interface EmbedIssueResult {
  issueId: string;
  key: string;
  contentHash: string;
  model: string;
  method: "llm" | "local";
  dimensions: number;
}

export interface EnrichedPrioritizationRecommendation extends PrioritizationRecommendationRecord {
  title: string;
  status: string;
  severity: string;
  category: string | null;
  projectKey: string;
  assigneeName: string | null;
  dueDate: string | null;
}

export interface PrioritizeWorkspaceIssuesResult {
  scopeLabel: string;
  scannedOpenCount: number;
  recommendations: EnrichedPrioritizationRecommendation[];
  method: "llm" | "heuristic";
  telemetry: PrioritizeIssuesGatewayResult["telemetry"];
  advisoryNote: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const ISSUE_KEY_MENTION_REGEX = /\b([A-Z]{2,10}-\d+)\b/g;

function extractIssueKeyMentions(text: string): string[] {
  const matches = text.match(ISSUE_KEY_MENTION_REGEX) ?? [];
  return Array.from(new Set(matches));
}

function buildCanonicalIssueText(title: string, description: string): string {
  const cleanTitle = title.trim();
  const cleanDesc = description.trim();
  return cleanDesc.length > 0 ? `${cleanTitle}\n\n${cleanDesc}` : cleanTitle;
}

function sha256Hex(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

export class AiGatewayService {
  constructor(
    private readonly aiClient: AIServiceClient,
    private readonly projectRepository: ProjectRepository,
    private readonly issueRepository: IssueRepository,
    private readonly commentRepository: CommentRepository,
    private readonly embeddingRepository: IssueEmbeddingRepository,
    private readonly cache: CacheStore = new NoopCacheStore(),
  ) {}

  async generateIssueDraft(
    workspaceId: string,
    body: GenerateIssueDraftBody,
    requestId: string,
  ): Promise<AnalyzeIssueGatewayResult> {
    const projectName = await this.resolveAuthorizedProjectName(workspaceId, body.projectId);

    return this.aiClient.analyzeIssue({
      description: body.description,
      projectName,
      additionalContext: body.additionalContext,
      requestId,
    });
  }

  async categorizeIssue(
    workspaceId: string,
    body: CategorizeIssueBody,
    requestId: string,
  ): Promise<CategorizeIssueGatewayResult> {
    const projectName = await this.resolveAuthorizedProjectName(workspaceId, body.projectId);

    return this.aiClient.categorizeIssue({
      title: body.title,
      description: body.description,
      issueType: body.issueType,
      labels: body.labels,
      projectName,
      mode: body.mode,
      requestId,
    });
  }

  async embedSingleIssue(
    workspaceId: string,
    issueId: string,
    requestId: string,
    mode: EmbeddingMode = "auto",
  ): Promise<EmbedIssueResult> {
    const issue = await this.embeddingRepository.findIndexableIssueById(workspaceId, issueId);
    if (!issue) {
      throw new NotFoundError("Issue was not found in this workspace");
    }

    const canonicalText = buildCanonicalIssueText(issue.title, issue.description);
    const contentHash = sha256Hex(canonicalText);
    const batch = await this.aiClient.generateEmbeddings({
      texts: [canonicalText],
      mode,
      requestId,
    });

    const first = batch.items[0];
    if (!first) {
      throw new Error("Embedding service returned empty vector batch");
    }

    await this.embeddingRepository.upsertEmbedding({
      issueId: issue.id,
      workspaceId: issue.workspaceId,
      projectId: issue.projectId,
      contentHash,
      model: batch.model,
      embedding: first.embedding,
    });

    return {
      issueId: issue.id,
      key: issue.key,
      contentHash,
      model: batch.model,
      method: batch.method,
      dimensions: batch.dimensions,
    };
  }

  async summarizeIssueDiscussion(
    workspaceId: string,
    issueRef: string,
    mode: "auto" | "llm" | "heuristic",
    requestId: string,
  ): Promise<SummarizeDiscussionGatewayResult> {
    const issue = UUID_REGEX.test(issueRef)
      ? await this.issueRepository.findById(workspaceId, issueRef)
      : await this.issueRepository.findByKey(workspaceId, issueRef.toUpperCase());

    if (!issue) {
      throw new NotFoundError("Issue was not found in this workspace");
    }

    const { comments } = await this.commentRepository.listByIssue(workspaceId, issue.id, {
      page: 1,
      limit: 60,
      sortOrder: "asc",
    });

    if (comments.length === 0) {
      throw new ValidationError("Add at least one comment before summarizing the discussion", [
        { field: "issueId", message: "Discussion has no comments to summarize" },
      ]);
    }

    return this.aiClient.summarizeDiscussion({
      issueKey: issue.key,
      title: issue.title,
      description: issue.description,
      status: issue.status,
      priority: issue.priority,
      comments: comments.map((c) => ({
        authorName: c.authorName,
        body: c.body,
        createdAt: c.createdAt.toISOString(),
      })),
      mode,
      requestId,
    });
  }

  async askProjectAssistant(
    workspaceId: string,
    body: ProjectAssistantBody,
    requestId: string,
  ): Promise<ProjectAssistantGatewayResult & { snapshot: ProjectContextSnapshotRecord }> {
    const { value: snapshot } = await this.cache.getOrSet(
      cacheKeys.aiContext(workspaceId, body.projectId),
      CACHE_TTL_SECONDS.AI_CONTEXT,
      () =>
        buildAuthorizedProjectContextSnapshot(
          workspaceId,
          this.projectRepository,
          this.issueRepository,
          body.projectId,
        ),
    );

    const result = await this.aiClient.askProjectAssistant({
      question: body.question,
      context: snapshot,
      mode: body.mode,
      requestId,
    });

    return {
      ...result,
      snapshot,
    };
  }

  async prioritizeIssues(
    workspaceId: string,
    body: PrioritizeIssuesBody,
    requestId: string,
  ): Promise<PrioritizeWorkspaceIssuesResult> {
    const scopeLabel = body.projectId
      ? ((await this.resolveAuthorizedProjectName(workspaceId, body.projectId)) ?? "Project")
      : "Workspace-wide";

    const [{ items: projects }, { items: workspaceIssues }] = await Promise.all([
      this.projectRepository.list({
        workspaceId,
        page: 1,
        limit: 50,
        includeArchived: false,
        sortBy: "updatedAt",
        sortOrder: "desc",
      }),
      this.issueRepository.list({
        workspaceId,
        ...(body.projectId ? { projectId: body.projectId } : {}),
        page: 1,
        limit: 100,
        includeArchived: false,
        sortBy: "updatedAt",
        sortOrder: "desc",
      }),
    ]);

    const openIssues = workspaceIssues.filter((issue) => issue.status !== "DONE");
    const nowMs = Date.now();

    const devCounts = new Map<string, number>();
    const overduePerProject = new Map<string, number>();

    for (const issue of openIssues) {
      if (issue.assigneeName) {
        devCounts.set(issue.assigneeName, (devCounts.get(issue.assigneeName) ?? 0) + 1);
      }
      if (issue.dueDate && issue.dueDate.getTime() < nowMs) {
        overduePerProject.set(issue.projectId, (overduePerProject.get(issue.projectId) ?? 0) + 1);
      }
    }

    const projectById = new Map(projects.map((p) => [p.id, p]));
    const projectImportanceById = new Map<string, ProjectImportanceLevel>();
    for (const proj of projects) {
      const projOverdue = overduePerProject.get(proj.id) ?? 0;
      const daysToDeadline = proj.deadline
        ? Math.ceil((proj.deadline.getTime() - nowMs) / DAY_MS)
        : null;
      if (
        proj.status === "ON_HOLD" ||
        projOverdue >= 2 ||
        (daysToDeadline !== null && daysToDeadline <= 3)
      ) {
        projectImportanceById.set(proj.id, "CRITICAL");
      } else if (projOverdue >= 1 || (daysToDeadline !== null && daysToDeadline <= 10)) {
        projectImportanceById.set(proj.id, "HIGH");
      } else {
        projectImportanceById.set(proj.id, "STANDARD");
      }
    }

    // Build reverse dependency counts: how many other open issues mention this key
    const mentionedAsDependencyCount = new Map<string, number>();
    for (const other of openIssues) {
      const keys = extractIssueKeyMentions(`${other.title} ${other.description}`);
      for (const mentionedKey of keys) {
        if (mentionedKey !== other.key) {
          mentionedAsDependencyCount.set(
            mentionedKey,
            (mentionedAsDependencyCount.get(mentionedKey) ?? 0) + 1,
          );
        }
      }
    }

    let targets = openIssues;
    if (body.issueId) {
      const specific = await this.issueRepository.findById(workspaceId, body.issueId);
      if (!specific || specific.archivedAt !== null) {
        throw new NotFoundError("Issue was not found in this workspace");
      }
      targets = [specific];
    } else if (openIssues.length === 0) {
      return {
        scopeLabel,
        scannedOpenCount: 0,
        recommendations: [],
        method: "heuristic",
        telemetry: {
          provider: "heuristic",
          model: "priority-scoring-v1",
          processingTimeMs: 0,
          promptTokens: null,
          completionTokens: null,
          totalTokens: null,
          attempts: 1,
          requestId,
        },
        advisoryNote:
          "No open issues found in this scope. Create or reopen issues to generate prioritization guidance.",
      };
    } else {
      targets = openIssues.slice(0, body.limit);
    }

    const candidates: PrioritizeCandidateGatewayInput[] = targets.map((issue) => {
      const proj = projectById.get(issue.projectId);
      const dueMs = issue.dueDate?.getTime() ?? null;
      const daysUntilDue = dueMs !== null ? Math.ceil((dueMs - nowMs) / DAY_MS) : null;
      const isOverdue = dueMs !== null && dueMs < nowMs && issue.status !== "DONE";
      const hasBlockedLabel = issue.labels.some((lbl) => lbl.name.toLowerCase().includes("block"));
      const lowerText = `${issue.title} ${issue.description}`.toLowerCase();
      const mentions = extractIssueKeyMentions(`${issue.title} ${issue.description}`).filter(
        (k) => k !== issue.key,
      );
      const explicitDeps = body.issueId && body.dependencyKeys ? body.dependencyKeys : [];
      const mergedDeps = Array.from(new Set([...explicitDeps, ...mentions]));
      const blocksHint =
        /\b(blocks?|blocking|blocker)\b/.test(lowerText) ||
        (mentionedAsDependencyCount.get(issue.key) ?? 0) > 0;
      const blockingCount = Math.max(
        mentionedAsDependencyCount.get(issue.key) ?? 0,
        blocksHint ? Math.max(1, mergedDeps.length) : 0,
      );

      return {
        issueId: issue.id,
        key: issue.key,
        title: issue.title,
        description: issue.description.slice(0, 2000),
        type: issue.type,
        status: issue.status,
        currentPriority: issue.priority,
        severity: issue.severity,
        category: issue.aiCategory,
        dueDate: issue.dueDate ? issue.dueDate.toISOString().slice(0, 10) : null,
        daysUntilDue,
        isOverdue,
        isBlocked: hasBlockedLabel || /\bblocked by\b|\bwaiting on\b/.test(lowerText),
        blockingCount,
        dependencies: mergedDeps,
        affectedUsersCount:
          body.issueId && body.affectedUsersCount !== undefined ? body.affectedUsersCount : null,
        projectKey: issue.projectKey,
        projectName: proj?.name ?? issue.projectKey,
        projectImportance: projectImportanceById.get(issue.projectId) ?? "STANDARD",
        assigneeName: issue.assigneeName,
        assigneeOpenIssuesCount: issue.assigneeName
          ? (devCounts.get(issue.assigneeName) ?? 1)
          : null,
      };
    });

    const availableDevelopers: PrioritizeDeveloperLoadInput[] = Array.from(devCounts.entries())
      .map(([developerName, openCount]) => ({ developerName, openIssues: openCount }))
      .sort((a, b) => a.openIssues - b.openIssues);

    const result = await this.aiClient.prioritizeIssues({
      scopeLabel,
      issues: candidates,
      availableDevelopers,
      mode: body.mode,
      requestId,
    });

    const issueById = new Map(targets.map((item) => [item.id, item]));
    const enriched: EnrichedPrioritizationRecommendation[] = [];
    for (const rec of result.recommendations) {
      const src = issueById.get(rec.issueId);
      if (!src) continue;
      enriched.push({
        ...rec,
        title: src.title,
        status: src.status,
        severity: src.severity,
        category: src.aiCategory,
        projectKey: src.projectKey,
        assigneeName: src.assigneeName,
        dueDate: src.dueDate ? src.dueDate.toISOString().slice(0, 10) : null,
      });
    }

    return {
      scopeLabel:
        body.issueId && targets[0] ? `${targets[0].key} — ${targets[0].title}` : scopeLabel,
      scannedOpenCount: targets.length,
      recommendations: enriched,
      method: result.method,
      telemetry: result.telemetry,
      advisoryNote: result.advisoryNote,
    };
  }

  async findDuplicateIssues(
    workspaceId: string,
    body: FindDuplicatesBody,
    requestId: string,
  ): Promise<FindDuplicatesResult> {
    if (body.projectId) {
      await this.resolveAuthorizedProjectName(workspaceId, body.projectId);
    }

    // Ensure workspace issues are indexed into pgvector before similarity search
    const activeIssues = await this.embeddingRepository.listIndexableIssues(
      workspaceId,
      body.projectId,
      100,
    );
    const indexedNowCount = await this.syncStaleIssueEmbeddings(activeIssues, body.mode, requestId);

    const queryText = buildCanonicalIssueText(body.title, body.description);
    const queryBatch = await this.aiClient.generateEmbeddings({
      texts: [queryText],
      mode: body.mode,
      requestId,
    });
    const queryItem = queryBatch.items[0];
    if (!queryItem) {
      throw new Error("Embedding service returned empty query vector");
    }

    const candidates = await this.embeddingRepository.findSimilarIssues({
      workspaceId,
      queryVector: queryItem.embedding,
      threshold: body.threshold,
      limit: body.limit,
      projectId: body.projectId,
      excludeIssueId: body.excludeIssueId,
    });

    if (candidates.length === 0) {
      return {
        matches: [],
        threshold: body.threshold,
        scannedCount: activeIssues.length,
        indexedNowCount,
        embeddingMethod: queryBatch.method,
        embeddingModel: queryBatch.model,
      };
    }

    const explainMode = body.mode === "local" ? "heuristic" : body.mode;
    const explained = await this.aiClient.explainDuplicates({
      queryTitle: body.title,
      queryDescription: body.description,
      candidates: candidates.map((c) => ({
        issueId: c.issueId,
        key: c.key,
        title: c.title,
        description: c.description,
        status: c.status,
        similarityScore: Number(c.similarityScore.toFixed(4)),
      })),
      mode: explainMode,
      requestId,
    });

    const explanationById = new Map(explained.explanations.map((item) => [item.issueId, item]));
    const matches: DuplicateIssueMatchRecord[] = candidates.map((candidate) => {
      const exp = explanationById.get(candidate.issueId);
      const roundedScore = Number(candidate.similarityScore.toFixed(4));
      return {
        issueId: candidate.issueId,
        projectId: candidate.projectId,
        key: candidate.key,
        title: candidate.title,
        status: candidate.status,
        priority: candidate.priority,
        type: candidate.type,
        similarityScore: roundedScore,
        explanation:
          exp?.explanation ??
          `Cosine similarity ${Math.round(roundedScore * 100)}% with ${candidate.key}.`,
        overlapAreas: exp?.overlapAreas ?? [],
        recommendedAction:
          exp?.recommendedAction ??
          (roundedScore >= 0.8 ? "REVIEW_POSSIBLE_DUPLICATE" : "LIKELY_RELATED"),
      };
    });

    return {
      matches,
      threshold: body.threshold,
      scannedCount: activeIssues.length,
      indexedNowCount,
      embeddingMethod: queryBatch.method,
      embeddingModel: queryBatch.model,
    };
  }

  private async syncStaleIssueEmbeddings(
    issues: readonly IndexableIssueRecord[],
    mode: EmbeddingMode,
    requestId: string,
  ): Promise<number> {
    const stale: Array<{ issue: IndexableIssueRecord; text: string; contentHash: string }> = [];

    for (const issue of issues) {
      const text = buildCanonicalIssueText(issue.title, issue.description);
      const contentHash = sha256Hex(text);
      if (issue.existingHash !== contentHash || !issue.existingModel) {
        stale.push({ issue, text, contentHash });
      }
    }

    if (stale.length === 0) {
      return 0;
    }

    // Batch in chunks of 32 matching FastAPI /api/v1/ai/embeddings limits
    let synced = 0;
    for (let offset = 0; offset < stale.length; offset += 32) {
      const chunk = stale.slice(offset, offset + 32);
      const batch = await this.aiClient.generateEmbeddings({
        texts: chunk.map((entry) => entry.text),
        mode,
        requestId,
      });

      for (let i = 0; i < chunk.length; i += 1) {
        const entry = chunk[i];
        const embedded = batch.items[i];
        if (!entry || !embedded) continue;

        await this.embeddingRepository.upsertEmbedding({
          issueId: entry.issue.id,
          workspaceId: entry.issue.workspaceId,
          projectId: entry.issue.projectId,
          contentHash: entry.contentHash,
          model: batch.model,
          embedding: embedded.embedding,
        });
        synced += 1;
      }
    }

    return synced;
  }

  private async resolveAuthorizedProjectName(
    workspaceId: string,
    projectId: string | undefined,
  ): Promise<string | undefined> {
    if (!projectId) {
      return undefined;
    }

    const project = await this.projectRepository.findById(workspaceId, projectId);
    if (!project) {
      throw new NotFoundError("Project was not found in this workspace");
    }

    return `${project.key} — ${project.name}`;
  }
}
