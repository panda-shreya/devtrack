import {
  ISSUE_CATEGORIES,
  ISSUE_PRIORITIES,
  ISSUE_SEVERITIES,
  ISSUE_STATUSES,
  ISSUE_TYPES,
  PROJECT_STATUSES,
  WORKSPACE_ROLES,
} from "@devtrack/shared";
import { z } from "zod";

export const loginFormSchema = z.object({
  email: z.string().trim().email("Enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});

export const registerFormSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(100),
  email: z.string().trim().email("Enter a valid email address"),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128)
    .regex(/[A-Z]/, "Must include at least one uppercase letter")
    .regex(/[a-z]/, "Must include at least one lowercase letter")
    .regex(/[0-9]/, "Must include at least one number"),
});

export const createWorkspaceFormSchema = z.object({
  name: z.string().trim().min(2, "Workspace name must be at least 2 characters").max(80),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9-]*$/, "Use lowercase letters, numbers, and hyphens only")
    .optional(),
});

export const updateWorkspaceFormSchema = z.object({
  name: z.string().trim().min(2, "Workspace name must be at least 2 characters").max(80),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug may contain lowercase letters, numbers, and hyphens")
    .min(2)
    .max(50),
});

export const inviteMemberFormSchema = z.object({
  email: z.string().trim().email("Enter a valid email address"),
  role: z.enum(WORKSPACE_ROLES),
});

export const acceptInvitationFormSchema = z.object({
  token: z.string().trim().min(16, "Paste a valid invitation token"),
});

export const createProjectFormSchema = z.object({
  name: z.string().trim().min(2, "Project name must be at least 2 characters").max(100),
  key: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z][A-Z0-9]{1,7}$/, "Key must be 2-8 uppercase alphanumeric chars (e.g. DEV)"),
  description: z.string().trim().max(4000).optional(),
  status: z.enum(PROJECT_STATUSES),
  deadline: z.string().optional(),
  leadId: z.string().optional(),
});

export const updateProjectFormSchema = z.object({
  name: z.string().trim().min(2, "Project name must be at least 2 characters").max(100),
  description: z.string().trim().max(4000),
  status: z.enum(PROJECT_STATUSES),
  deadline: z.string(),
  leadId: z.string(),
});

export const createIssueApiSchema = z.object({
  projectId: z.string().uuid("Select a valid project"),
  title: z.string().trim().min(3, "Title must be at least 3 characters").max(200),
  description: z.string().trim().max(10000),
  type: z.enum(ISSUE_TYPES),
  status: z.enum(ISSUE_STATUSES),
  priority: z.enum(ISSUE_PRIORITIES),
  severity: z.enum(ISSUE_SEVERITIES),
  aiCategory: z.union([z.enum(ISSUE_CATEGORIES), z.literal("")]).optional(),
  assigneeId: z.string().optional(),
  dueDate: z.string().optional(),
  labelsText: z.string().max(300).optional(),
});

export const commentBodySchema = z.object({
  body: z
    .string()
    .trim()
    .min(1, "Comment cannot be empty")
    .max(5000, "Comment cannot exceed 5000 characters"),
});

export const aiDraftPromptSchema = z.object({
  projectId: z.string().optional(),
  description: z
    .string()
    .trim()
    .min(10, "Describe the bug or request in at least 10 characters")
    .max(8000, "Description cannot exceed 8000 characters"),
  additionalContext: z.string().trim().max(2000).optional(),
});

export const projectAssistantPromptSchema = z.object({
  projectId: z.string().optional(),
  question: z
    .string()
    .trim()
    .min(4, "Enter a question with at least 4 characters")
    .max(1500, "Question cannot exceed 1500 characters"),
});

export type LoginFormValues = z.infer<typeof loginFormSchema>;
export type RegisterFormValues = z.infer<typeof registerFormSchema>;
export type CreateWorkspaceFormValues = z.infer<typeof createWorkspaceFormSchema>;
export type UpdateWorkspaceFormValues = z.infer<typeof updateWorkspaceFormSchema>;
export type InviteMemberFormValues = z.infer<typeof inviteMemberFormSchema>;
export type AcceptInvitationFormValues = z.infer<typeof acceptInvitationFormSchema>;
export type CreateProjectFormValues = z.infer<typeof createProjectFormSchema>;
export type UpdateProjectFormValues = z.infer<typeof updateProjectFormSchema>;
export type CreateIssueApiFormValues = z.infer<typeof createIssueApiSchema>;
export type CommentBodyFormValues = z.infer<typeof commentBodySchema>;
export type AiDraftPromptFormValues = z.infer<typeof aiDraftPromptSchema>;
export type ProjectAssistantPromptFormValues = z.infer<typeof projectAssistantPromptSchema>;
