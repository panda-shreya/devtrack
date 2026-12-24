import { z } from "zod";

export { workspaceParamsSchema, type WorkspaceParams } from "../../utils/validation-schemas.js";

export const listWorkspaceActivitiesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  projectId: z.string().uuid().optional(),
});

export type ListWorkspaceActivitiesQuery = z.infer<typeof listWorkspaceActivitiesQuerySchema>;
