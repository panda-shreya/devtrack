import { apiClient } from "../api-client";
import type { CommentBodyFormValues } from "../schemas";
import type {
  ApiPaginatedEnvelope,
  ApiSuccessEnvelope,
  CommentDto,
  PaginationMeta,
} from "../types";

export interface ListCommentsParams {
  page?: number;
  limit?: number;
  sortOrder?: "asc" | "desc";
}

export async function listIssueComments(
  workspaceId: string,
  issueRef: string,
  params: ListCommentsParams = {},
): Promise<{ items: CommentDto[]; pagination: PaginationMeta }> {
  const res = await apiClient.get<ApiPaginatedEnvelope<CommentDto>>(
    `/workspaces/${workspaceId}/issues/${encodeURIComponent(issueRef)}/comments`,
    { params },
  );
  return {
    items: res.data.data,
    pagination: res.data.meta.pagination,
  };
}

export async function createIssueComment(
  workspaceId: string,
  issueRef: string,
  payload: CommentBodyFormValues,
): Promise<CommentDto> {
  const res = await apiClient.post<ApiSuccessEnvelope<CommentDto>>(
    `/workspaces/${workspaceId}/issues/${encodeURIComponent(issueRef)}/comments`,
    payload,
  );
  return res.data.data;
}

export async function updateIssueComment(
  workspaceId: string,
  issueRef: string,
  commentId: string,
  payload: CommentBodyFormValues,
): Promise<CommentDto> {
  const res = await apiClient.patch<ApiSuccessEnvelope<CommentDto>>(
    `/workspaces/${workspaceId}/issues/${encodeURIComponent(issueRef)}/comments/${commentId}`,
    payload,
  );
  return res.data.data;
}

export async function deleteIssueComment(
  workspaceId: string,
  issueRef: string,
  commentId: string,
): Promise<{ id: string; deleted: boolean }> {
  const res = await apiClient.delete<ApiSuccessEnvelope<{ id: string; deleted: boolean }>>(
    `/workspaces/${workspaceId}/issues/${encodeURIComponent(issueRef)}/comments/${commentId}`,
  );
  return res.data.data;
}
