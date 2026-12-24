import { ISSUE_TYPES } from "@devtrack/shared";
import { z } from "zod";

export { workspaceParamsSchema, type WorkspaceParams } from "../../utils/validation-schemas.js";
export { issueRefParamsSchema } from "../issues/validator.js";

export const issueEmbeddingParamsSchema = z.object({
  workspaceId: z.string().uuid(),
  issueId: z.string().uuid(),
});

export const summarizeDiscussionBodySchema = z
  .object({
    mode: z.enum(["auto", "llm", "heuristic"]).default("auto"),
  })
  .default({ mode: "auto" });

export const generateIssueDraftBodySchema = z.object({
  projectId: z.string().uuid().optional(),
  description: z
    .string()
    .trim()
    .min(10, "Describe the bug or request in at least 10 characters")
    .max(8000, "Description cannot exceed 8000 characters"),
  additionalContext: z.string().trim().max(2000).optional(),
});

export const categorizeIssueBodySchema = z.object({
  projectId: z.string().uuid().optional(),
  title: z.string().trim().min(3, "Title must be at least 3 characters").max(200),
  description: z.string().trim().max(8000).default(""),
  issueType: z.enum(ISSUE_TYPES).optional(),
  labels: z.array(z.string().trim().min(1).max(32)).max(15).optional(),
  mode: z.enum(["auto", "llm", "heuristic"]).default("auto"),
});

export const findDuplicatesBodySchema = z.object({
  projectId: z.string().uuid().optional(),
  excludeIssueId: z.string().uuid().optional(),
  title: z.string().trim().min(3, "Title must be at least 3 characters").max(200),
  description: z.string().trim().max(8000).default(""),
  threshold: z.coerce.number().min(0.3).max(0.99).default(0.72),
  limit: z.coerce.number().int().min(1).max(20).default(5),
  mode: z.enum(["auto", "llm", "local"]).default("auto"),
});

export const projectAssistantBodySchema = z.object({
  question: z
    .string()
    .trim()
    .min(4, "Ask a question in at least 4 characters")
    .max(1500, "Question cannot exceed 1500 characters"),
  projectId: z.string().uuid().optional(),
  mode: z.enum(["auto", "llm", "heuristic"]).default("auto"),
});

export const prioritizeIssuesBodySchema = z.object({
  projectId: z.string().uuid().optional(),
  issueId: z.string().uuid().optional(),
  affectedUsersCount: z.coerce.number().int().min(0).max(100_000_000).optional(),
  dependencyKeys: z
    .array(
      z
        .string()
        .trim()
        .min(2)
        .max(32)
        .transform((v) => v.toUpperCase()),
    )
    .max(15)
    .optional(),
  limit: z.coerce.number().int().min(1).max(25).default(10),
  mode: z.enum(["auto", "llm", "heuristic"]).default("auto"),
});

export type IssueEmbeddingParams = z.infer<typeof issueEmbeddingParamsSchema>;
export type SummarizeDiscussionParams = { workspaceId: string; issueId: string };
export type SummarizeDiscussionBody = z.infer<typeof summarizeDiscussionBodySchema>;
export type GenerateIssueDraftBody = z.infer<typeof generateIssueDraftBodySchema>;
export type CategorizeIssueBody = z.infer<typeof categorizeIssueBodySchema>;
export type FindDuplicatesBody = z.infer<typeof findDuplicatesBodySchema>;
export type ProjectAssistantBody = z.infer<typeof projectAssistantBodySchema>;
export type PrioritizeIssuesBody = z.infer<typeof prioritizeIssuesBodySchema>;
