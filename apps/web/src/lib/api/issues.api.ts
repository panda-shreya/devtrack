import type {
  IssueCategory,
  IssuePriority,
  IssueSeverity,
  IssueStatus,
  IssueType,
} from "@devtrack/shared";
import { apiClient } from "../api-client";
import type { CreateIssueApiFormValues } from "../schemas";
import type {
  ApiPaginatedEnvelope,
  ApiSuccessEnvelope,
  IssueActivityDto,
  IssueDto,
  IssueLabelDto,
  PaginationMeta,
} from "../types";

export interface ListIssuesParams {
  page?: number;
  limit?: number;
  projectId?: string;
  status?: IssueStatus;
  priority?: IssuePriority;
  assigneeId?: string;
  label?: string;
  search?: string;
  includeArchived?: boolean;
  sortBy?: "createdAt" | "updatedAt" | "priority" | "dueDate" | "number" | "position";
  sortOrder?: "asc" | "desc";
}

export interface UpdateIssuePayload {
  title?: string;
  description?: string;
  type?: IssueType;
  status?: IssueStatus;
  priority?: IssuePriority;
  severity?: IssueSeverity;
  aiCategory?: IssueCategory | null;
  assigneeId?: string | null;
  dueDate?: string | null;
  position?: number;
  labels?: string[];
}

export function parseLabelsText(labelsText?: string): string[] {
  if (!labelsText) return [];
  return Array.from(
    new Set(
      labelsText
        .split(",")
        .map((s) => s.trim().toLowerCase())
        .filter((s) => s.length > 0),
    ),
  ).slice(0, 10);
}

export async function listIssues(
  workspaceId: string,
  params: ListIssuesParams = {},
): Promise<{ items: IssueDto[]; pagination: PaginationMeta }> {
  const res = await apiClient.get<ApiPaginatedEnvelope<IssueDto>>(
    `/workspaces/${workspaceId}/issues`,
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

export async function getIssueByRef(workspaceId: string, issueRef: string): Promise<IssueDto> {
  const res = await apiClient.get<ApiSuccessEnvelope<IssueDto>>(
    `/workspaces/${workspaceId}/issues/${encodeURIComponent(issueRef)}`,
  );
  return res.data.data;
}

export async function createIssue(
  workspaceId: string,
  payload: CreateIssueApiFormValues,
): Promise<IssueDto> {
  const labels = parseLabelsText(payload.labelsText);
  const body = {
    projectId: payload.projectId,
    title: payload.title,
    description: payload.description,
    type: payload.type,
    status: payload.status,
    priority: payload.priority,
    severity: payload.severity,
    ...(payload.aiCategory ? { aiCategory: payload.aiCategory } : {}),
    ...(payload.assigneeId && payload.assigneeId.length > 0
      ? { assigneeId: payload.assigneeId }
      : {}),
    ...(payload.dueDate && payload.dueDate.length > 0
      ? { dueDate: new Date(payload.dueDate).toISOString() }
      : {}),
    ...(labels.length > 0 ? { labels } : {}),
  };

  const res = await apiClient.post<ApiSuccessEnvelope<IssueDto>>(
    `/workspaces/${workspaceId}/issues`,
    body,
  );
  return res.data.data;
}

export async function updateIssue(
  workspaceId: string,
  issueId: string,
  payload: UpdateIssuePayload,
): Promise<IssueDto> {
  const res = await apiClient.patch<ApiSuccessEnvelope<IssueDto>>(
    `/workspaces/${workspaceId}/issues/${issueId}`,
    payload,
  );
  return res.data.data;
}

export async function updateIssueStatus(
  workspaceId: string,
  issueId: string,
  status: IssueStatus,
): Promise<IssueDto> {
  return updateIssue(workspaceId, issueId, { status });
}

export async function archiveIssue(workspaceId: string, issueId: string): Promise<IssueDto> {
  const res = await apiClient.delete<ApiSuccessEnvelope<IssueDto>>(
    `/workspaces/${workspaceId}/issues/${issueId}`,
  );
  return res.data.data;
}

export async function restoreIssue(workspaceId: string, issueId: string): Promise<IssueDto> {
  const res = await apiClient.post<ApiSuccessEnvelope<IssueDto>>(
    `/workspaces/${workspaceId}/issues/${issueId}/restore`,
  );
  return res.data.data;
}

export async function listIssueActivities(
  workspaceId: string,
  issueRef: string,
): Promise<IssueActivityDto[]> {
  const res = await apiClient.get<ApiSuccessEnvelope<IssueActivityDto[]>>(
    `/workspaces/${workspaceId}/issues/${encodeURIComponent(issueRef)}/activities`,
  );
  return res.data.data;
}

export async function listWorkspaceLabels(workspaceId: string): Promise<IssueLabelDto[]> {
  const res = await apiClient.get<ApiSuccessEnvelope<IssueLabelDto[]>>(
    `/workspaces/${workspaceId}/issues/labels`,
  );
  return res.data.data;
}
