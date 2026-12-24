import { apiClient } from "../api-client";
import type { ApiPaginatedEnvelope, PaginationMeta, WorkspaceActivityDto } from "../types";

export async function listWorkspaceActivities(
  workspaceId: string,
  params: { page?: number; limit?: number; projectId?: string } = {},
): Promise<{ items: WorkspaceActivityDto[]; pagination: PaginationMeta }> {
  const res = await apiClient.get<ApiPaginatedEnvelope<WorkspaceActivityDto>>(
    `/workspaces/${workspaceId}/activities`,
    { params },
  );
  return {
    items: res.data.data,
    pagination: res.data.meta.pagination,
  };
}
