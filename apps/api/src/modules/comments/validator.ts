import { z } from "zod";
import { issueRefParamsSchema } from "../issues/validator.js";

export { issueRefParamsSchema, type IssueRefParams } from "../issues/validator.js";

export const commentParamsSchema = issueRefParamsSchema.extend({
  commentId: z.string().uuid(),
});

export const commentBodySchema = z.object({
  body: z
    .string()
    .trim()
    .min(1, "Comment cannot be empty")
    .max(5000, "Comment cannot exceed 5000 characters"),
});

export const listCommentsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sortOrder: z.enum(["asc", "desc"]).default("asc"),
});

export type CommentParams = z.infer<typeof commentParamsSchema>;
export type CommentBody = z.infer<typeof commentBodySchema>;
export type ListCommentsQuery = z.infer<typeof listCommentsQuerySchema>;
