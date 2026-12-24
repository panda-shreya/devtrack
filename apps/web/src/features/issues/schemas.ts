import { ISSUE_PRIORITIES, ISSUE_SEVERITIES, ISSUE_STATUSES, ISSUE_TYPES } from "@devtrack/shared";
import { z } from "zod";

export const createIssueSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, "Title must be at least 3 characters.")
    .max(140, "Title must be 140 characters or fewer."),
  description: z
    .string()
    .trim()
    .min(10, "Provide at least 10 characters of context.")
    .max(4000, "Description is too long."),
  projectKey: z.enum(["DEV", "API", "UI"]),
  type: z.enum(ISSUE_TYPES),
  status: z.enum(ISSUE_STATUSES),
  priority: z.enum(ISSUE_PRIORITIES),
  severity: z.enum(ISSUE_SEVERITIES),
  assigneeId: z.string(),
  dueDate: z.string().min(1, "Select a target due date."),
  labelsText: z.string().max(120, "Keep labels concise."),
});

export type CreateIssueFormValues = z.infer<typeof createIssueSchema>;

export const commentSchema = z.object({
  body: z
    .string()
    .trim()
    .min(2, "Comment cannot be empty.")
    .max(2000, "Comment must be under 2,000 characters."),
});

export type CommentFormValues = z.infer<typeof commentSchema>;
