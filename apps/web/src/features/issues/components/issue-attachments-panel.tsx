"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Check,
  Download,
  FileText,
  Paperclip,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { useWorkspaceContext } from "@/components/layout/workspace-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  ALLOWED_ATTACHMENT_EXTENSIONS,
  deleteIssueAttachment,
  getAttachmentSignedDownloadUrl,
  listIssueAttachments,
  uploadIssueAttachment,
  validateAttachmentClientFile,
} from "@/lib/api/attachments.api";
import { getApiErrorMessage } from "@/lib/api-client";
import { formatFileSize } from "@/lib/format-activity";
import type { AttachmentDto } from "@/lib/types";
import { useAuth } from "@/providers/app-providers";

function formatShortDateTime(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleString("en-US", {
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function IssueAttachmentsPanel({
  workspaceId,
  issueKey,
  isArchived,
}: {
  workspaceId: string;
  issueKey: string;
  isArchived: boolean;
}) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { activeWorkspace } = useWorkspaceContext();
  const isAdminOrManager = activeWorkspace?.role === "ADMIN" || activeWorkspace?.role === "MANAGER";

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [clientError, setClientError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const attachmentsQuery = useQuery({
    queryKey: ["issue-attachments", workspaceId, issueKey],
    queryFn: () => listIssueAttachments(workspaceId, issueKey),
    enabled: workspaceId.length > 0 && issueKey.length > 0,
  });

  const invalidateAttachments = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["issue-attachments", workspaceId, issueKey] }),
      queryClient.invalidateQueries({ queryKey: ["issue-activities", workspaceId, issueKey] }),
    ]);
  };

  const uploadMutation = useMutation({
    mutationFn: (file: File) => uploadIssueAttachment(workspaceId, issueKey, file),
    onSuccess: async () => {
      setClientError(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
      await invalidateAttachments();
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (attachmentId: string) =>
      deleteIssueAttachment(workspaceId, issueKey, attachmentId),
    onSuccess: async () => {
      setConfirmDeleteId(null);
      await invalidateAttachments();
    },
  });

  const handleSelectedFile = (file: File | undefined) => {
    if (!file || isArchived) return;
    const validationErr = validateAttachmentClientFile(file);
    if (validationErr) {
      setClientError(validationErr);
      return;
    }
    setClientError(null);
    uploadMutation.mutate(file);
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    handleSelectedFile(event.target.files?.[0]);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragActive(false);
    handleSelectedFile(event.dataTransfer.files?.[0]);
  };

  const handleDownload = async (attachment: AttachmentDto) => {
    try {
      setClientError(null);
      setDownloadingId(attachment.id);
      const signed = await getAttachmentSignedDownloadUrl(workspaceId, issueKey, attachment.id);
      const link = document.createElement("a");
      link.href = signed.resolvedUrl;
      link.download = attachment.fileName;
      link.rel = "noopener noreferrer";
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (error) {
      setClientError(getApiErrorMessage(error));
    } finally {
      setDownloadingId(null);
    }
  };

  const attachments = attachmentsQuery.data ?? [];
  const mutationError = uploadMutation.error ?? deleteMutation.error;
  const activeErrorMessage =
    clientError ?? (mutationError ? getApiErrorMessage(mutationError) : null);

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2">
            <Paperclip className="h-4 w-4 text-accent-hover" />
            <span>Attachments</span>
            <Badge tone="neutral" className="font-mono text-[10px]">
              {attachments.length}
            </Badge>
          </CardTitle>

          <span className="font-mono text-[10px] text-txt-muted">Max 10 MB</span>
        </div>
      </CardHeader>

      <CardContent className="space-y-3.5">
        {activeErrorMessage ? (
          <div
            role="alert"
            className="flex items-center justify-between gap-2 rounded-xl border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger"
          >
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              <span>{activeErrorMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => setClientError(null)}
              className="rounded px-1.5 py-0.5 text-[11px] hover:bg-danger/20"
            >
              Dismiss
            </button>
          </div>
        ) : null}

        {!isArchived ? (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleDrop}
            className={`flex flex-wrap items-center justify-between gap-3 rounded-inner border border-dashed px-4 py-3 text-xs transition-colors ${
              dragActive
                ? "border-accent-primary bg-accent-primary/10"
                : "border-border-subtle bg-sidebar/60 hover:border-border-strong"
            }`}
          >
            <div className="space-y-0.5">
              <p className="font-medium text-txt-primary">
                {uploadMutation.isPending ? "Uploading attachment..." : "Drop a file or browse"}
              </p>
              <p className="text-[11px] text-txt-muted">
                Allowed: {ALLOWED_ATTACHMENT_EXTENSIONS.join(", ")}
              </p>
            </div>

            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept={ALLOWED_ATTACHMENT_EXTENSIONS.join(",")}
                onChange={handleFileChange}
                className="hidden"
                aria-label="Upload attachment"
              />
              <Button
                type="button"
                size="sm"
                variant="secondary"
                leftIcon={<Upload className="h-3.5 w-3.5" />}
                loading={uploadMutation.isPending}
                onClick={() => fileInputRef.current?.click()}
              >
                Attach file
              </Button>
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-warning/30 bg-warning/10 px-3.5 py-2 text-xs text-warning">
            This issue is archived. Restore it before uploading new attachments.
          </div>
        )}

        {attachmentsQuery.isLoading ? (
          <div className="space-y-2">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : attachmentsQuery.isError ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-xs text-danger">
            <span>{getApiErrorMessage(attachmentsQuery.error)}</span>
            <Button
              size="sm"
              variant="secondary"
              leftIcon={<RefreshCw className="h-3 w-3" />}
              onClick={() => void attachmentsQuery.refetch()}
            >
              Retry
            </Button>
          </div>
        ) : attachments.length === 0 ? (
          <p className="text-xs text-txt-muted">No files attached to {issueKey} yet.</p>
        ) : (
          <ul className="space-y-2">
            {attachments.map((attachment) => {
              const canDelete = attachment.uploadedById === user?.id || isAdminOrManager;
              const isConfirming = confirmDeleteId === attachment.id;

              return (
                <li
                  key={attachment.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-inner border border-border-subtle bg-sidebar/70 px-3.5 py-2.5 text-xs"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border-subtle bg-surface text-txt-secondary">
                      <FileText className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate font-medium text-txt-primary">{attachment.fileName}</p>
                      <p className="font-mono text-[10px] text-txt-muted">
                        {formatFileSize(attachment.sizeBytes)} &middot; {attachment.uploadedByName}{" "}
                        &middot; {formatShortDateTime(attachment.createdAt)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="ghost"
                      leftIcon={<Download className="h-3.5 w-3.5" />}
                      loading={downloadingId === attachment.id}
                      onClick={() => void handleDownload(attachment)}
                    >
                      Download
                    </Button>

                    {canDelete ? (
                      isConfirming ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            aria-label="Confirm delete attachment"
                            disabled={deleteMutation.isPending}
                            onClick={() => deleteMutation.mutate(attachment.id)}
                            className="inline-flex items-center gap-1 rounded-md bg-danger/20 px-2 py-1 text-[11px] font-medium text-danger hover:bg-danger/30 disabled:opacity-60"
                          >
                            <Check className="h-3 w-3" />
                            <span>Confirm</span>
                          </button>
                          <button
                            type="button"
                            aria-label="Cancel delete attachment"
                            onClick={() => setConfirmDeleteId(null)}
                            className="rounded-md p-1 text-txt-muted hover:bg-elevated hover:text-txt-primary"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          aria-label={`Delete ${attachment.fileName}`}
                          onClick={() => setConfirmDeleteId(attachment.id)}
                          className="rounded-md p-1.5 text-txt-muted transition-colors hover:bg-danger/15 hover:text-danger"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
