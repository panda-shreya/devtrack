import { logger } from "../config/logger.js";
import {
  QUEUE_NAMES,
  type AiIssueAnalysisJobPayload,
  type DiscussionSummarizationJobPayload,
  type EmbeddingGenerationJobPayload,
  type NotificationDeliveryJobPayload,
  type QueuePayloadMap,
  type WeeklySummaryJobPayload,
} from "../jobs/queue-definitions.js";
import type { AIServiceClient } from "../modules/ai/client.js";
import type { IssueEmbeddingRepository } from "../modules/ai/embedding-repository.js";
import { buildAuthorizedProjectContextSnapshot } from "../modules/ai/project-context.js";
import { AiGatewayService } from "../modules/ai/service.js";
import type { CommentRepository } from "../modules/comments/repository.js";
import type { IssueRepository } from "../modules/issues/repository.js";
import type { NotificationRepository } from "../modules/notifications/repository.js";
import type { ProjectRepository } from "../modules/projects/repository.js";
import { NoopCacheStore, type CacheStore } from "../utils/cache.js";

export interface JobProcessorDependencies {
  aiClient: AIServiceClient;
  projectRepository: ProjectRepository;
  issueRepository: IssueRepository;
  commentRepository: CommentRepository;
  embeddingRepository: IssueEmbeddingRepository;
  notificationRepository: NotificationRepository;
  cacheStore?: CacheStore;
}

export interface DevTrackJobHandlers {
  [QUEUE_NAMES.AI_ISSUE_ANALYSIS]: (payload: AiIssueAnalysisJobPayload) => Promise<unknown>;
  [QUEUE_NAMES.EMBEDDING_GENERATION]: (payload: EmbeddingGenerationJobPayload) => Promise<unknown>;
  [QUEUE_NAMES.DISCUSSION_SUMMARIZATION]: (
    payload: DiscussionSummarizationJobPayload,
  ) => Promise<unknown>;
  [QUEUE_NAMES.NOTIFICATION_DELIVERY]: (
    payload: NotificationDeliveryJobPayload,
  ) => Promise<unknown>;
  [QUEUE_NAMES.WEEKLY_SUMMARIES]: (payload: WeeklySummaryJobPayload) => Promise<unknown>;
}

/**
 * Pure, dependency-injected job handlers shared by BullMQ Redis workers and test runners.
 */
export function createJobHandlers(deps: JobProcessorDependencies): DevTrackJobHandlers {
  const gateway = new AiGatewayService(
    deps.aiClient,
    deps.projectRepository,
    deps.issueRepository,
    deps.commentRepository,
    deps.embeddingRepository,
    deps.cacheStore ?? new NoopCacheStore(),
  );

  return {
    [QUEUE_NAMES.AI_ISSUE_ANALYSIS]: async (payload) => {
      logger.info("Processing AI issue analysis job", {
        workspaceId: payload.workspaceId,
        requestId: payload.requestId,
      });
      return gateway.generateIssueDraft(
        payload.workspaceId,
        {
          ...(payload.projectId ? { projectId: payload.projectId } : {}),
          description: payload.description,
          ...(payload.additionalContext ? { additionalContext: payload.additionalContext } : {}),
        },
        payload.requestId,
      );
    },

    [QUEUE_NAMES.EMBEDDING_GENERATION]: async (payload) => {
      logger.info("Processing issue embedding job", {
        workspaceId: payload.workspaceId,
        issueId: payload.issueId,
        trigger: payload.trigger,
      });
      return gateway.embedSingleIssue(payload.workspaceId, payload.issueId, payload.requestId);
    },

    [QUEUE_NAMES.DISCUSSION_SUMMARIZATION]: async (payload) => {
      logger.info("Processing discussion summarization job", {
        workspaceId: payload.workspaceId,
        issueRef: payload.issueRef,
      });
      return gateway.summarizeIssueDiscussion(
        payload.workspaceId,
        payload.issueRef,
        payload.mode,
        payload.requestId,
      );
    },

    [QUEUE_NAMES.NOTIFICATION_DELIVERY]: async (payload) => {
      const created = await deps.notificationRepository.scanUpcomingDeadlines(
        payload.workspaceId,
        payload.withinHours,
      );
      logger.info("Processed deadline notification delivery job", {
        workspaceId: payload.workspaceId,
        notificationsCreated: created.length,
      });
      return {
        workspaceId: payload.workspaceId,
        withinHours: payload.withinHours,
        notificationsCreated: created.length,
      };
    },

    [QUEUE_NAMES.WEEKLY_SUMMARIES]: async (payload) => {
      const snapshot = await buildAuthorizedProjectContextSnapshot(
        payload.workspaceId,
        deps.projectRepository,
        deps.issueRepository,
        payload.projectId,
      );
      const assistantResult = await deps.aiClient.askProjectAssistant({
        question: `Generate a concise weekly engineering delivery summary for ${snapshot.scopeLabel} (week ${payload.weekKey}). Highlight completed output, overdue risks, and top developer priorities.`,
        context: snapshot,
        mode: "auto",
        requestId: payload.requestId,
      });

      return {
        weekKey: payload.weekKey,
        scopeLabel: snapshot.scopeLabel,
        generatedAt: snapshot.generatedAt,
        metrics: {
          totalIssues: snapshot.totalIssues,
          openIssues: snapshot.openIssues,
          completedIssues: snapshot.completedIssues,
          overdueIssuesCount: snapshot.overdueIssuesCount,
        },
        summary: assistantResult.response,
        method: assistantResult.method,
        telemetry: assistantResult.telemetry,
      };
    },
  };
}

export type AnyWorkerPayload = QueuePayloadMap[Exclude<
  keyof QueuePayloadMap,
  "devtrack-dead-letter"
>];
