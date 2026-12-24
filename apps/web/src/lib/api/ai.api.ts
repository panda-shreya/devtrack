import type { IssueType } from "@devtrack/shared";
import { apiClient } from "../api-client";
import type {
  ApiSuccessEnvelope,
  CategorizeIssueResponseDto,
  CategorizeMode,
  FindDuplicatesResponseDto,
  GenerateIssueDraftResponseDto,
  PrioritizeIssuesResponseDto,
  ProjectAssistantResponseDto,
  SummarizeDiscussionResponseDto,
} from "../types";

export interface GenerateIssueDraftPayload {
  projectId?: string | undefined;
  description: string;
  additionalContext?: string | undefined;
}

export interface CategorizeIssuePayload {
  projectId?: string | undefined;
  title: string;
  description?: string | undefined;
  issueType?: IssueType | undefined;
  labels?: string[] | undefined;
  mode?: CategorizeMode | undefined;
}

export async function generateIssueDraft(
  workspaceId: string,
  payload: GenerateIssueDraftPayload,
): Promise<GenerateIssueDraftResponseDto> {
  const res = await apiClient.post<ApiSuccessEnvelope<GenerateIssueDraftResponseDto>>(
    `/workspaces/${workspaceId}/ai/issues/draft`,
    {
      description: payload.description,
      ...(payload.projectId ? { projectId: payload.projectId } : {}),
      ...(payload.additionalContext ? { additionalContext: payload.additionalContext } : {}),
    },
  );
  return res.data.data;
}

export async function categorizeIssue(
  workspaceId: string,
  payload: CategorizeIssuePayload,
): Promise<CategorizeIssueResponseDto> {
  const res = await apiClient.post<ApiSuccessEnvelope<CategorizeIssueResponseDto>>(
    `/workspaces/${workspaceId}/ai/issues/categorize`,
    {
      title: payload.title,
      description: payload.description ?? "",
      ...(payload.projectId ? { projectId: payload.projectId } : {}),
      ...(payload.issueType ? { issueType: payload.issueType } : {}),
      ...(payload.labels && payload.labels.length > 0 ? { labels: payload.labels } : {}),
      ...(payload.mode ? { mode: payload.mode } : {}),
    },
  );
  return res.data.data;
}

export interface FindDuplicatesPayload {
  projectId?: string | undefined;
  excludeIssueId?: string | undefined;
  title: string;
  description?: string | undefined;
  threshold?: number | undefined;
  limit?: number | undefined;
}

export async function findDuplicateIssues(
  workspaceId: string,
  payload: FindDuplicatesPayload,
): Promise<FindDuplicatesResponseDto> {
  const res = await apiClient.post<ApiSuccessEnvelope<FindDuplicatesResponseDto>>(
    `/workspaces/${workspaceId}/ai/issues/duplicates`,
    {
      title: payload.title,
      description: payload.description ?? "",
      ...(payload.projectId ? { projectId: payload.projectId } : {}),
      ...(payload.excludeIssueId ? { excludeIssueId: payload.excludeIssueId } : {}),
      ...(payload.threshold !== undefined ? { threshold: payload.threshold } : {}),
      ...(payload.limit !== undefined ? { limit: payload.limit } : {}),
    },
  );
  return res.data.data;
}

export async function summarizeIssueDiscussion(
  workspaceId: string,
  issueRef: string,
): Promise<SummarizeDiscussionResponseDto> {
  const res = await apiClient.post<ApiSuccessEnvelope<SummarizeDiscussionResponseDto>>(
    `/workspaces/${workspaceId}/ai/issues/${issueRef}/summarize`,
    {},
  );
  return res.data.data;
}

export async function askProjectAssistant(
  workspaceId: string,
  payload: { question: string; projectId?: string | undefined },
): Promise<ProjectAssistantResponseDto> {
  const res = await apiClient.post<ApiSuccessEnvelope<ProjectAssistantResponseDto>>(
    `/workspaces/${workspaceId}/ai/assistant`,
    {
      question: payload.question,
      ...(payload.projectId ? { projectId: payload.projectId } : {}),
    },
  );
  return res.data.data;
}

export interface PrioritizeIssuesPayload {
  projectId?: string | undefined;
  issueId?: string | undefined;
  affectedUsersCount?: number | undefined;
  dependencyKeys?: string[] | undefined;
  limit?: number | undefined;
  mode?: "auto" | "llm" | "heuristic" | undefined;
}

export async function prioritizeWorkspaceIssues(
  workspaceId: string,
  payload: PrioritizeIssuesPayload = {},
): Promise<PrioritizeIssuesResponseDto> {
  const res = await apiClient.post<ApiSuccessEnvelope<PrioritizeIssuesResponseDto>>(
    `/workspaces/${workspaceId}/ai/prioritize`,
    payload,
  );
  return res.data.data;
}
