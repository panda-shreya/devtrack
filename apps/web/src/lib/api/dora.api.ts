import { apiClient } from "../api-client";
import type {
  AnalyticsRange,
  ApiSuccessEnvelope,
  DoraMetricsReportDto,
  EnrichedDeploymentEventDto,
} from "../types";

export interface GetDoraParams {
  range?: AnalyticsRange | undefined;
  projectId?: string | undefined;
  environment?: string | undefined;
}

export async function getDoraMetrics(
  workspaceId: string,
  params: GetDoraParams = {},
): Promise<DoraMetricsReportDto> {
  const res = await apiClient.get<ApiSuccessEnvelope<DoraMetricsReportDto>>(
    `/workspaces/${workspaceId}/dora`,
    {
      params: {
        range: params.range ?? "30d",
        ...(params.projectId ? { projectId: params.projectId } : {}),
        ...(params.environment && params.environment !== "all"
          ? { environment: params.environment }
          : {}),
      },
    },
  );
  return res.data.data;
}

export interface RecordDeploymentPayload {
  projectId: string;
  environment: string;
  commitSha: string;
  versionTag?: string | undefined;
  status: "SUCCESS" | "FAILED" | "ROLLED_BACK";
  deployedAt?: string | undefined;
  commitTimestamp?: string | undefined;
  recoveredAt?: string | undefined;
}

export async function recordDeploymentEvent(
  workspaceId: string,
  payload: RecordDeploymentPayload,
): Promise<EnrichedDeploymentEventDto> {
  const res = await apiClient.post<ApiSuccessEnvelope<EnrichedDeploymentEventDto>>(
    `/workspaces/${workspaceId}/dora/deployments`,
    payload,
  );
  return res.data.data;
}

export async function markDeploymentRecovered(
  workspaceId: string,
  deploymentId: string,
  recoveredAt?: string,
): Promise<EnrichedDeploymentEventDto> {
  const res = await apiClient.patch<ApiSuccessEnvelope<EnrichedDeploymentEventDto>>(
    `/workspaces/${workspaceId}/dora/deployments/${deploymentId}/recover`,
    recoveredAt ? { recoveredAt } : {},
  );
  return res.data.data;
}
