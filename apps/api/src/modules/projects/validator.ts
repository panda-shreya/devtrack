import { PROJECT_ROLES, PROJECT_STATUSES } from "@devtrack/shared";
import { z } from "zod";
import {
  booleanQueryFlagSchema,
  isoDateInputSchema,
  sortOrderSchema,
  workspaceParamsSchema,
} from "../../utils/validation-schemas.js";

export { workspaceParamsSchema, type WorkspaceParams } from "../../utils/validation-schemas.js";

export const projectParamsSchema = workspaceParamsSchema.extend({
  projectId: z.string().uuid(),
});

export const projectMemberParamsSchema = projectParamsSchema.extend({
  projectMemberId: z.string().uuid(),
});

export const createProjectBodySchema = z.object({
  name: z.string().trim().min(2, "Project name must be at least 2 characters").max(100),
  key: z
    .string()
    .trim()
    .toUpperCase()
    .regex(
      /^[A-Z][A-Z0-9]{1,7}$/,
      "Project key must be 2-8 uppercase alphanumeric characters starting with a letter",
    ),
  description: z.string().trim().max(4000).nullable().optional(),
  status: z.enum(PROJECT_STATUSES).default("ACTIVE"),
  deadline: isoDateInputSchema.nullable().optional(),
  leadId: z.string().uuid().nullable().optional(),
});

export const updateProjectBodySchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Project name must be at least 2 characters")
      .max(100)
      .optional(),
    description: z.string().trim().max(4000).nullable().optional(),
    status: z.enum(PROJECT_STATUSES).optional(),
    deadline: isoDateInputSchema.nullable().optional(),
    leadId: z.string().uuid().nullable().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one updatable field must be provided",
  });

export const listProjectsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(PROJECT_STATUSES).optional(),
  search: z.string().trim().min(1).max(100).optional(),
  includeArchived: booleanQueryFlagSchema,
  sortBy: z.enum(["createdAt", "updatedAt", "name", "deadline"]).default("createdAt"),
  sortOrder: sortOrderSchema,
});

export const addProjectMemberBodySchema = z.object({
  workspaceMemberId: z.string().uuid(),
  projectRole: z.enum(PROJECT_ROLES).default("MEMBER"),
});

export const updateProjectMemberBodySchema = z.object({
  projectRole: z.enum(PROJECT_ROLES),
});

export type ProjectParams = z.infer<typeof projectParamsSchema>;
export type ProjectMemberParams = z.infer<typeof projectMemberParamsSchema>;
export type CreateProjectBody = z.infer<typeof createProjectBodySchema>;
export type UpdateProjectBody = z.infer<typeof updateProjectBodySchema>;
export type ListProjectsQuery = z.infer<typeof listProjectsQuerySchema>;
export type AddProjectMemberBody = z.infer<typeof addProjectMemberBodySchema>;
export type UpdateProjectMemberBody = z.infer<typeof updateProjectMemberBodySchema>;
