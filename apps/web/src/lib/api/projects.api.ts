import type { ProjectRole, ProjectStatus } from "@devtrack/shared";
import { apiClient } from "../api-client";
import type { CreateProjectFormValues, UpdateProjectFormValues } from "../schemas";
import type {
  ApiPaginatedEnvelope,
  ApiSuccessEnvelope,
  PaginationMeta,
  ProjectDto,
  ProjectMemberDto,
  ProjectOverviewDto,
} from "../types";

export interface ListProjectsParams {
  page?: number;
  limit?: number;
  status?: ProjectStatus;
  search?: string;
  includeArchived?: boolean;
}

export async function listProjects(
  workspaceId: string,
  params: ListProjectsParams = {},
): Promise<{ items: ProjectDto[]; pagination: PaginationMeta }> {
  const res = await apiClient.get<ApiPaginatedEnvelope<ProjectDto>>(
    `/workspaces/${workspaceId}/projects`,
    {
      params: {
        ...params,
        ...(params.includeArchived ? { includeArchived: "true" } : {}),
      },
    },
  );
  return {
    items: res.data.data,
    pagination: res.data.meta.pagination,
  };
}

export async function createProject(
  workspaceId: string,
  payload: CreateProjectFormValues,
): Promise<ProjectDto> {
  const body = {
    name: payload.name,
    key: payload.key,
    status: payload.status,
    ...(payload.description && payload.description.length > 0
      ? { description: payload.description }
      : {}),
    ...(payload.deadline && payload.deadline.length > 0
      ? { deadline: new Date(payload.deadline).toISOString() }
      : {}),
    ...(payload.leadId && payload.leadId.length > 0 ? { leadId: payload.leadId } : {}),
  };

  const res = await apiClient.post<ApiSuccessEnvelope<ProjectDto>>(
    `/workspaces/${workspaceId}/projects`,
    body,
  );
  return res.data.data;
}

export async function updateProject(
  workspaceId: string,
  projectId: string,
  payload: UpdateProjectFormValues,
): Promise<ProjectDto> {
  const body = {
    name: payload.name,
    description: payload.description.length > 0 ? payload.description : null,
    status: payload.status,
    deadline: payload.deadline.length > 0 ? new Date(payload.deadline).toISOString() : null,
    leadId: payload.leadId.length > 0 ? payload.leadId : null,
  };

  const res = await apiClient.patch<ApiSuccessEnvelope<ProjectDto>>(
    `/workspaces/${workspaceId}/projects/${projectId}`,
    body,
  );
  return res.data.data;
}

export async function archiveProject(workspaceId: string, projectId: string): Promise<ProjectDto> {
  const res = await apiClient.delete<ApiSuccessEnvelope<ProjectDto>>(
    `/workspaces/${workspaceId}/projects/${projectId}`,
  );
  return res.data.data;
}

export async function restoreProject(workspaceId: string, projectId: string): Promise<ProjectDto> {
  const res = await apiClient.post<ApiSuccessEnvelope<ProjectDto>>(
    `/workspaces/${workspaceId}/projects/${projectId}/restore`,
  );
  return res.data.data;
}

export async function getProjectOverview(
  workspaceId: string,
  projectId: string,
): Promise<ProjectOverviewDto> {
  const res = await apiClient.get<ApiSuccessEnvelope<ProjectOverviewDto>>(
    `/workspaces/${workspaceId}/projects/${projectId}/overview`,
  );
  return res.data.data;
}

export async function addProjectMember(
  workspaceId: string,
  projectId: string,
  workspaceMemberId: string,
  projectRole: ProjectRole,
): Promise<ProjectMemberDto> {
  const res = await apiClient.post<ApiSuccessEnvelope<ProjectMemberDto>>(
    `/workspaces/${workspaceId}/projects/${projectId}/members`,
    { workspaceMemberId, projectRole },
  );
  return res.data.data;
}

export async function updateProjectMemberRole(
  workspaceId: string,
  projectId: string,
  projectMemberId: string,
  projectRole: ProjectRole,
): Promise<ProjectMemberDto> {
  const res = await apiClient.patch<ApiSuccessEnvelope<ProjectMemberDto>>(
    `/workspaces/${workspaceId}/projects/${projectId}/members/${projectMemberId}`,
    { projectRole },
  );
  return res.data.data;
}

export async function removeProjectMember(
  workspaceId: string,
  projectId: string,
  projectMemberId: string,
): Promise<void> {
  await apiClient.delete(
    `/workspaces/${workspaceId}/projects/${projectId}/members/${projectMemberId}`,
  );
}
