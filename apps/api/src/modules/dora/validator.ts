import { DEPLOYMENT_SOURCES, DEPLOYMENT_STATUSES } from "@devtrack/shared";
import { z } from "zod";
import { isoDateInputSchema } from "../../utils/validation-schemas.js";

export const DORA_RANGES = ["7d", "14d", "30d", "90d"] as const;
export type DoraRange = (typeof DORA_RANGES)[number];

export const workspaceParamsSchema = z.object({
  workspaceId: z.string().uuid(),
});

export const doraQuerySchema = z.object({
  range: z.enum(DORA_RANGES).default("30d"),
  projectId: z.string().uuid().optional(),
  environment: z.string().trim().min(1).max(40).optional(),
});

export const recordDeploymentBodySchema = z.object({
  projectId: z.string().uuid(),
  environment: z
    .string()
    .trim()
    .min(1)
    .max(40)
    .default("production")
    .transform((value) => value.toLowerCase()),
  commitSha: z
    .string()
    .trim()
    .regex(/^[a-fA-F0-9]{7,40}$/, "Must be a valid 7-40 character hex commit SHA"),
  versionTag: z.string().trim().min(1).max(64).optional(),
  status: z.enum(DEPLOYMENT_STATUSES),
  source: z.enum(DEPLOYMENT_SOURCES).default("MANUAL"),
  deployedAt: isoDateInputSchema.optional(),
  commitTimestamp: isoDateInputSchema.optional(),
  recoveredAt: isoDateInputSchema.optional(),
});

export const recoverDeploymentParamsSchema = z.object({
  workspaceId: z.string().uuid(),
  deploymentId: z.string().uuid(),
});

export const recoverDeploymentBodySchema = z.object({
  recoveredAt: isoDateInputSchema.optional(),
});

export const githubWebhookBodySchema = z.object({
  projectKey: z
    .string()
    .trim()
    .min(1)
    .max(16)
    .transform((value) => value.toUpperCase()),
  environment: z
    .string()
    .trim()
    .min(1)
    .max(40)
    .default("production")
    .transform((value) => value.toLowerCase()),
  commitSha: z
    .string()
    .trim()
    .regex(/^[a-fA-F0-9]{7,40}$/, "Must be a valid 7-40 character hex commit SHA"),
  versionTag: z.string().trim().min(1).max(64).optional(),
  status: z.enum(DEPLOYMENT_STATUSES),
  deployedAt: isoDateInputSchema.optional(),
  commitTimestamp: isoDateInputSchema.optional(),
  recoveredAt: isoDateInputSchema.optional(),
});

export type WorkspaceParams = z.infer<typeof workspaceParamsSchema>;
export type DoraQuery = z.infer<typeof doraQuerySchema>;
export type RecordDeploymentBody = z.infer<typeof recordDeploymentBodySchema>;
export type RecoverDeploymentParams = z.infer<typeof recoverDeploymentParamsSchema>;
export type RecoverDeploymentBody = z.infer<typeof recoverDeploymentBodySchema>;
export type GithubWebhookBody = z.infer<typeof githubWebhookBodySchema>;
