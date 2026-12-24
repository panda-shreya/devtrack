import { z } from "zod";

export const ANALYTICS_RANGES = ["7d", "14d", "30d", "90d"] as const;
export type AnalyticsRange = (typeof ANALYTICS_RANGES)[number];

export const workspaceParamsSchema = z.object({
  workspaceId: z.string().uuid(),
});

export const analyticsQuerySchema = z.object({
  range: z.enum(ANALYTICS_RANGES).default("30d"),
  projectId: z.string().uuid().optional(),
});

export const weeklySummaryBodySchema = z.object({
  range: z.enum(ANALYTICS_RANGES).default("7d"),
  projectId: z.string().uuid().optional(),
  mode: z.enum(["auto", "llm", "heuristic"]).default("auto"),
});

export type WorkspaceParams = z.infer<typeof workspaceParamsSchema>;
export type AnalyticsQuery = z.infer<typeof analyticsQuerySchema>;
export type WeeklySummaryBody = z.infer<typeof weeklySummaryBodySchema>;
