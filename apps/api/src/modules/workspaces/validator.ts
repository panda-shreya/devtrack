import { WORKSPACE_ROLES } from "@devtrack/shared";
import { z } from "zod";
import { workspaceParamsSchema } from "../../utils/validation-schemas.js";

export { workspaceParamsSchema, type WorkspaceParams } from "../../utils/validation-schemas.js";

export const memberParamsSchema = workspaceParamsSchema.extend({
  memberId: z.string().uuid(),
});

export const invitationParamsSchema = workspaceParamsSchema.extend({
  invitationId: z.string().uuid(),
});

const slugField = z
  .string()
  .trim()
  .toLowerCase()
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    "Slug may contain only lowercase letters, numbers, and hyphens",
  )
  .min(2)
  .max(50);

export const createWorkspaceBodySchema = z.object({
  name: z.string().trim().min(2, "Workspace name must be at least 2 characters").max(80),
  slug: slugField.optional(),
});

export const updateWorkspaceBodySchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Workspace name must be at least 2 characters")
      .max(80)
      .optional(),
    slug: slugField.optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least name or slug to update workspace",
  });

export const createInvitationBodySchema = z.object({
  email: z.string().trim().toLowerCase().email("Must be a valid email address").max(255),
  role: z.enum(WORKSPACE_ROLES).default("DEVELOPER"),
});

export const updateMemberRoleBodySchema = z.object({
  role: z.enum(WORKSPACE_ROLES),
});

export const acceptInvitationBodySchema = z.object({
  token: z.string().trim().min(16, "Invalid invitation token").max(256),
});

export type MemberParams = z.infer<typeof memberParamsSchema>;
export type InvitationParams = z.infer<typeof invitationParamsSchema>;
export type CreateWorkspaceBody = z.infer<typeof createWorkspaceBodySchema>;
export type UpdateWorkspaceBody = z.infer<typeof updateWorkspaceBodySchema>;
export type CreateInvitationBody = z.infer<typeof createInvitationBodySchema>;
export type UpdateMemberRoleBody = z.infer<typeof updateMemberRoleBodySchema>;
export type AcceptInvitationBody = z.infer<typeof acceptInvitationBodySchema>;
