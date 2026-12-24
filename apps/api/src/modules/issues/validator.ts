import {
  ISSUE_CATEGORIES,
  ISSUE_PRIORITIES,
  ISSUE_SEVERITIES,
  ISSUE_STATUSES,
  ISSUE_TYPES,
} from "@devtrack/shared";
import { z } from "zod";
import {
  booleanQueryFlagSchema,
  isoDateInputSchema,
  sortOrderSchema,
  workspaceParamsSchema,
} from "../../utils/validation-schemas.js";

export { workspaceParamsSchema, type WorkspaceParams } from "../../utils/validation-schemas.js";

const uuidOrIssueKey = z.union([
  z.string().uuid(),
  z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z][A-Z0-9]{1,7}-\d+$/, "Must be a valid issue UUID or key (e.g. DEV-1)"),
]);

export const issueParamsSchema = workspaceParamsSchema.extend({
  issueId: z.string().uuid(),
});

export const issueRefParamsSchema = workspaceParamsSchema.extend({
  issueId: uuidOrIssueKey,
});

const labelsArraySchema = z
  .array(z.string().trim().toLowerCase().min(1).max(32))
  .max(10, "A maximum of 10 labels can be attached per issue")
  .transform((items) => Array.from(new Set(items)));

export const createIssueBodySchema = z.object({
  projectId: z.string().uuid(),
  title: z.string().trim().min(3, "Issue title must be at least 3 characters").max(200),
  description: z.string().trim().max(10000).default(""),
  type: z.enum(ISSUE_TYPES).default("TASK"),
  status: z.enum(ISSUE_STATUSES).default("BACKLOG"),
  priority: z.enum(ISSUE_PRIORITIES).default("MEDIUM"),
  severity: z.enum(ISSUE_SEVERITIES).default("MEDIUM"),
  aiCategory: z.enum(ISSUE_CATEGORIES).nullable().optional(),
  assigneeId: z.string().uuid().nullable().optional(),
  dueDate: isoDateInputSchema.nullable().optional(),
  position: z.number().finite().min(0).default(1000),
  labels: labelsArraySchema.optional(),
});

export const updateIssueBodySchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(3, "Issue title must be at least 3 characters")
      .max(200)
      .optional(),
    description: z.string().trim().max(10000).optional(),
    type: z.enum(ISSUE_TYPES).optional(),
    status: z.enum(ISSUE_STATUSES).optional(),
    priority: z.enum(ISSUE_PRIORITIES).optional(),
    severity: z.enum(ISSUE_SEVERITIES).optional(),
    aiCategory: z.enum(ISSUE_CATEGORIES).nullable().optional(),
    assigneeId: z.string().uuid().nullable().optional(),
    dueDate: isoDateInputSchema.nullable().optional(),
    position: z.number().finite().min(0).optional(),
    labels: labelsArraySchema.optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one updatable field must be provided",
  });

export const listIssuesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  projectId: z.string().uuid().optional(),
  status: z.enum(ISSUE_STATUSES).optional(),
  priority: z.enum(ISSUE_PRIORITIES).optional(),
  severity: z.enum(ISSUE_SEVERITIES).optional(),
  type: z.enum(ISSUE_TYPES).optional(),
  assigneeId: z.string().uuid().optional(),
  label: z.string().trim().toLowerCase().min(1).max(32).optional(),
  search: z.string().trim().min(1).max(100).optional(),
  includeArchived: booleanQueryFlagSchema,
  sortBy: z
    .enum(["createdAt", "updatedAt", "priority", "dueDate", "position", "number"])
    .default("createdAt"),
  sortOrder: sortOrderSchema,
});

export type IssueParams = z.infer<typeof issueParamsSchema>;
export type IssueRefParams = z.infer<typeof issueRefParamsSchema>;
export type CreateIssueBody = z.infer<typeof createIssueBodySchema>;
export type UpdateIssueBody = z.infer<typeof updateIssueBodySchema>;
export type ListIssuesQuery = z.infer<typeof listIssuesQuerySchema>;
