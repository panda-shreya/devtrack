import { z } from "zod";
import { QUEUE_NAMES } from "../../jobs/queue-definitions.js";

export { workspaceParamsSchema, type WorkspaceParams } from "../../utils/validation-schemas.js";

const queueEnumValues = Object.values(QUEUE_NAMES) as [string, ...string[]];

export const jobLookupParamsSchema = z.object({
  workspaceId: z.string().uuid(),
  queueName: z.enum(queueEnumValues),
  jobId: z.string().trim().min(1).max(160),
});

export const enqueueIssueEmbedParamsSchema = z.object({
  workspaceId: z.string().uuid(),
  issueId: z.string().uuid(),
});

export const enqueueAiAnalysisBodySchema = z.object({
  projectId: z.string().uuid().optional(),
  description: z.string().trim().min(10).max(8000),
  additionalContext: z.string().trim().max(2000).optional(),
  idempotencyKey: z.string().trim().min(4).max(120).optional(),
});

export const enqueueSummarizeBodySchema = z.object({
  issueRef: z.string().trim().min(2).max(64),
  mode: z.enum(["auto", "llm", "heuristic"]).default("auto"),
  idempotencyKey: z.string().trim().min(4).max(120).optional(),
});

export const enqueueDeadlineScanBodySchema = z
  .object({
    withinHours: z.coerce.number().int().min(1).max(168).default(24),
  })
  .default({ withinHours: 24 });

export const enqueueWeeklyReportBodySchema = z
  .object({
    projectId: z.string().uuid().optional(),
    weekKey: z
      .string()
      .trim()
      .regex(/^\d{4}-W\d{2}$/, "weekKey must use ISO week format like 2026-W51")
      .optional(),
  })
  .default({});
