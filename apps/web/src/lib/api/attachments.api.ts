import { apiClient, resolveBackendUrl } from "../api-client";
import type { ApiSuccessEnvelope, AttachmentDto, SignedDownloadUrlDto } from "../types";

export const MAX_ATTACHMENT_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export const ALLOWED_ATTACHMENT_EXTENSIONS = [
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".gif",
  ".pdf",
  ".txt",
  ".log",
  ".md",
  ".json",
  ".csv",
  ".zip",
] as const;

export function validateAttachmentClientFile(file: File): string | null {
  if (file.size <= 0) {
    return "Cannot upload an empty file.";
  }
  if (file.size > MAX_ATTACHMENT_SIZE_BYTES) {
    return `"${file.name}" exceeds the 10 MB limit.`;
  }
  const dotIdx = file.name.lastIndexOf(".");
  const ext = dotIdx >= 0 ? file.name.slice(dotIdx).toLowerCase() : "";
  if (
    !ALLOWED_ATTACHMENT_EXTENSIONS.includes(ext as (typeof ALLOWED_ATTACHMENT_EXTENSIONS)[number])
  ) {
    return `File type "${ext || "unknown"}" is not allowed. Supported: ${ALLOWED_ATTACHMENT_EXTENSIONS.join(", ")}`;
  }
  return null;
}

export async function listIssueAttachments(
  workspaceId: string,
  issueRef: string,
): Promise<AttachmentDto[]> {
  const res = await apiClient.get<ApiSuccessEnvelope<AttachmentDto[]>>(
    `/workspaces/${workspaceId}/issues/${encodeURIComponent(issueRef)}/attachments`,
  );
  return res.data.data;
}

export async function uploadIssueAttachment(
  workspaceId: string,
  issueRef: string,
  file: File,
): Promise<AttachmentDto> {
  const formData = new FormData();
  formData.append("file", file);

  const res = await apiClient.post<ApiSuccessEnvelope<AttachmentDto>>(
    `/workspaces/${workspaceId}/issues/${encodeURIComponent(issueRef)}/attachments`,
    formData,
  );
  return res.data.data;
}

export async function getAttachmentSignedDownloadUrl(
  workspaceId: string,
  issueRef: string,
  attachmentId: string,
): Promise<SignedDownloadUrlDto & { resolvedUrl: string }> {
  const res = await apiClient.get<ApiSuccessEnvelope<SignedDownloadUrlDto>>(
    `/workspaces/${workspaceId}/issues/${encodeURIComponent(issueRef)}/attachments/${attachmentId}/download-url`,
  );
  return {
    ...res.data.data,
    resolvedUrl: resolveBackendUrl(res.data.data.downloadUrl),
  };
}

export async function deleteIssueAttachment(
  workspaceId: string,
  issueRef: string,
  attachmentId: string,
): Promise<{ id: string; deleted: boolean }> {
  const res = await apiClient.delete<ApiSuccessEnvelope<{ id: string; deleted: boolean }>>(
    `/workspaces/${workspaceId}/issues/${encodeURIComponent(issueRef)}/attachments/${attachmentId}`,
  );
  return res.data.data;
}
