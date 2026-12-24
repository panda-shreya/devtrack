import type { JobsOptions } from "bullmq";

export const QUEUE_NAMES = {
  AI_ISSUE_ANALYSIS: "devtrack-ai-issue-analysis",
  EMBEDDING_GENERATION: "devtrack-embedding-generation",
  DISCUSSION_SUMMARIZATION: "devtrack-discussion-summarization",
  NOTIFICATION_DELIVERY: "devtrack-notification-delivery",
  WEEKLY_SUMMARIES: "devtrack-weekly-summaries",
  DEAD_LETTER: "devtrack-dead-letter",
} as const;

export type QueueName = (typeof QUEUE_NAMES)[keyof typeof QUEUE_NAMES];

export const WORKER_CONCURRENCY: Record<Exclude<QueueName, "devtrack-dead-letter">, number> = {
  [QUEUE_NAMES.AI_ISSUE_ANALYSIS]: 3,
  [QUEUE_NAMES.EMBEDDING_GENERATION]: 5,
  [QUEUE_NAMES.DISCUSSION_SUMMARIZATION]: 3,
  [QUEUE_NAMES.NOTIFICATION_DELIVERY]: 10,
  [QUEUE_NAMES.WEEKLY_SUMMARIES]: 2,
};

export const DEFAULT_JOB_OPTIONS: JobsOptions = {
  attempts: 3,
  backoff: {
    type: "exponential",
    delay: 2000,
  },
  removeOnComplete: {
    age: 3600,
    count: 200,
  },
  removeOnFail: {
    age: 86400,
    count: 500,
  },
};

export interface AiIssueAnalysisJobPayload {
  workspaceId: string;
  actorId: string;
  requestId: string;
  projectId?: string | undefined;
  description: string;
  additionalContext?: string | undefined;
}

export interface EmbeddingGenerationJobPayload {
  workspaceId: string;
  issueId: string;
  requestId: string;
  trigger: "issue_created" | "issue_updated" | "manual";
  contentHash?: string | undefined;
}

export interface DiscussionSummarizationJobPayload {
  workspaceId: string;
  issueRef: string;
  actorId: string;
  requestId: string;
  mode: "auto" | "llm" | "heuristic";
}

export interface NotificationDeliveryJobPayload {
  workspaceId: string;
  actorId: string;
  requestId: string;
  withinHours: number;
}

export interface WeeklySummaryJobPayload {
  workspaceId: string;
  actorId: string;
  requestId: string;
  projectId?: string | undefined;
  weekKey: string;
}

export interface DeadLetterJobPayload {
  originalQueue: QueueName;
  originalJobId: string;
  workspaceId: string;
  payload: unknown;
  failedReason: string;
  attemptsMade: number;
  failedAt: string;
}

export type JobStatusState = "queued" | "active" | "completed" | "failed";

export interface TrackedJobRecord {
  id: string;
  queue: QueueName;
  workspaceId: string;
  status: JobStatusState;
  attemptsMade: number;
  maxAttempts: number;
  idempotencyKey: string | null;
  deduplicated?: boolean;
  result?: unknown;
  failedReason?: string | null;
  createdAt: string;
  updatedAt: string;
  finishedAt?: string | null;
}

export interface QueuePayloadMap {
  [QUEUE_NAMES.AI_ISSUE_ANALYSIS]: AiIssueAnalysisJobPayload;
  [QUEUE_NAMES.EMBEDDING_GENERATION]: EmbeddingGenerationJobPayload;
  [QUEUE_NAMES.DISCUSSION_SUMMARIZATION]: DiscussionSummarizationJobPayload;
  [QUEUE_NAMES.NOTIFICATION_DELIVERY]: NotificationDeliveryJobPayload;
  [QUEUE_NAMES.WEEKLY_SUMMARIES]: WeeklySummaryJobPayload;
  [QUEUE_NAMES.DEAD_LETTER]: DeadLetterJobPayload;
}
