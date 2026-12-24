import type { WorkspaceRole } from "@devtrack/shared";
import { apiClient } from "../api-client";
import type {
  CreateWorkspaceFormValues,
  InviteMemberFormValues,
  UpdateWorkspaceFormValues,
} from "../schemas";
import type {
  AcceptInvitationResultDto,
  ApiSuccessEnvelope,
  CreatedInvitationDto,
  InvitationDto,
  WorkspaceDto,
  WorkspaceMemberDto,
} from "../types";

export async function listWorkspaces(): Promise<WorkspaceDto[]> {
  const res = await apiClient.get<ApiSuccessEnvelope<WorkspaceDto[]>>("/workspaces");
  return res.data.data;
}

export async function createWorkspace(payload: CreateWorkspaceFormValues): Promise<WorkspaceDto> {
  const cleaned = {
    name: payload.name,
    ...(payload.slug && payload.slug.length > 0 ? { slug: payload.slug } : {}),
  };
  const res = await apiClient.post<ApiSuccessEnvelope<WorkspaceDto>>("/workspaces", cleaned);
  return res.data.data;
}

export async function updateWorkspace(
  workspaceId: string,
  payload: UpdateWorkspaceFormValues,
): Promise<WorkspaceDto> {
  const res = await apiClient.patch<ApiSuccessEnvelope<WorkspaceDto>>(
    `/workspaces/${workspaceId}`,
    payload,
  );
  return res.data.data;
}

export async function listWorkspaceMembers(workspaceId: string): Promise<WorkspaceMemberDto[]> {
  const res = await apiClient.get<ApiSuccessEnvelope<WorkspaceMemberDto[]>>(
    `/workspaces/${workspaceId}/members`,
  );
  return res.data.data;
}

export async function updateWorkspaceMemberRole(
  workspaceId: string,
  memberId: string,
  role: WorkspaceRole,
): Promise<WorkspaceMemberDto> {
  const res = await apiClient.patch<ApiSuccessEnvelope<WorkspaceMemberDto>>(
    `/workspaces/${workspaceId}/members/${memberId}`,
    { role },
  );
  return res.data.data;
}

export async function removeWorkspaceMember(workspaceId: string, memberId: string): Promise<void> {
  await apiClient.delete(`/workspaces/${workspaceId}/members/${memberId}`);
}

export async function listWorkspaceInvitations(workspaceId: string): Promise<InvitationDto[]> {
  const res = await apiClient.get<ApiSuccessEnvelope<InvitationDto[]>>(
    `/workspaces/${workspaceId}/invitations`,
  );
  return res.data.data;
}

export async function createWorkspaceInvitation(
  workspaceId: string,
  payload: InviteMemberFormValues,
): Promise<CreatedInvitationDto> {
  const res = await apiClient.post<ApiSuccessEnvelope<CreatedInvitationDto>>(
    `/workspaces/${workspaceId}/invitations`,
    payload,
  );
  return res.data.data;
}

export async function revokeWorkspaceInvitation(
  workspaceId: string,
  invitationId: string,
): Promise<InvitationDto> {
  const res = await apiClient.delete<ApiSuccessEnvelope<InvitationDto>>(
    `/workspaces/${workspaceId}/invitations/${invitationId}`,
  );
  return res.data.data;
}

export async function acceptWorkspaceInvitation(token: string): Promise<AcceptInvitationResultDto> {
  const res = await apiClient.post<ApiSuccessEnvelope<AcceptInvitationResultDto>>(
    "/workspaces/invitations/accept",
    { token },
  );
  return res.data.data;
}
