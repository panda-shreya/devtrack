import { apiClient } from "../api-client";
import type {
  AnalyticsRange,
  ApiSuccessEnvelope,
  WeeklyAnalyticsSummaryDto,
  WorkspaceAnalyticsReportDto,
} from "../types";

export interface GetAnalyticsParams {
  range?: AnalyticsRange | undefined;
  projectId?: string | undefined;
}

export async function getWorkspaceAnalytics(
  workspaceId: string,
  params: GetAnalyticsParams = {},
): Promise<WorkspaceAnalyticsReportDto> {
  const res = await apiClient.get<ApiSuccessEnvelope<WorkspaceAnalyticsReportDto>>(
    `/workspaces/${workspaceId}/analytics`,
    {
      params: {
        range: params.range ?? "30d",
        ...(params.projectId ? { projectId: params.projectId } : {}),
      },
    },
  );
  return res.data.data;
}

export async function generateWeeklyAnalyticsSummary(
  workspaceId: string,
  payload: {
    range?: AnalyticsRange | undefined;
    projectId?: string | undefined;
    mode?: "auto" | "llm" | "heuristic" | undefined;
  } = {},
): Promise<WeeklyAnalyticsSummaryDto> {
  const res = await apiClient.post<ApiSuccessEnvelope<WeeklyAnalyticsSummaryDto>>(
    `/workspaces/${workspaceId}/analytics/weekly-summary`,
    {
      range: payload.range ?? "7d",
      ...(payload.projectId ? { projectId: payload.projectId } : {}),
      mode: payload.mode ?? "auto",
    },
  );
  return res.data.data;
}
