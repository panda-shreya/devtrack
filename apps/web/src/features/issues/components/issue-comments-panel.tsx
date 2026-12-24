"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowUpDown,
  Check,
  MessageSquare,
  Pencil,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { useWorkspaceContext } from "@/components/layout/workspace-shell";
import { AiCallout } from "@/components/ui/ai-callout";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { summarizeIssueDiscussion } from "@/lib/api/ai.api";
import {
  createIssueComment,
  deleteIssueComment,
  listIssueComments,
  updateIssueComment,
} from "@/lib/api/comments.api";
import { getApiErrorMessage } from "@/lib/api-client";
import { commentBodySchema, type CommentBodyFormValues } from "@/lib/schemas";
import type { CommentDto, SummarizeDiscussionResponseDto } from "@/lib/types";
import { useAuth } from "@/providers/app-providers";

function formatCommentTimestamp(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleString("en-US", {
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function IssueCommentsPanel({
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

  const [page, setPage] = useState(1);
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("asc");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const [editValidationError, setEditValidationError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [summaryData, setSummaryData] = useState<SummarizeDiscussionResponseDto | null>(null);

  const commentsQuery = useQuery({
    queryKey: ["issue-comments", workspaceId, issueKey, { page, sortOrder }],
    queryFn: () =>
      listIssueComments(workspaceId, issueKey, {
        page,
        limit: 20,
        sortOrder,
      }),
    enabled: workspaceId.length > 0 && issueKey.length > 0,
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CommentBodyFormValues>({
    resolver: zodResolver(commentBodySchema),
    defaultValues: { body: "" },
  });

  const invalidateDiscussion = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["issue-comments", workspaceId, issueKey] }),
      queryClient.invalidateQueries({ queryKey: ["issue-activities", workspaceId, issueKey] }),
    ]);
  };

  const createMutation = useMutation({
    mutationFn: (values: CommentBodyFormValues) =>
      createIssueComment(workspaceId, issueKey, values),
    onSuccess: async () => {
      reset({ body: "" });
      await invalidateDiscussion();
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ commentId, body }: { commentId: string; body: string }) =>
      updateIssueComment(workspaceId, issueKey, commentId, { body }),
    onSuccess: async () => {
      setEditingId(null);
      setEditDraft("");
      setEditValidationError(null);
      await invalidateDiscussion();
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (commentId: string) => deleteIssueComment(workspaceId, issueKey, commentId),
    onSuccess: async () => {
      setConfirmDeleteId(null);
      await invalidateDiscussion();
    },
  });

  const summarizeMutation = useMutation({
    mutationFn: () => summarizeIssueDiscussion(workspaceId, issueKey),
    onSuccess: (res) => setSummaryData(res),
  });

  const startEditing = (comment: CommentDto) => {
    setConfirmDeleteId(null);
    setEditValidationError(null);
    updateMutation.reset();
    setEditingId(comment.id);
    setEditDraft(comment.body);
  };

  const handleSaveEdit = (comment: CommentDto) => {
    const parsed = commentBodySchema.safeParse({ body: editDraft });
    if (!parsed.success) {
      setEditValidationError(parsed.error.issues[0]?.message ?? "Invalid comment");
      return;
    }

    setEditValidationError(null);
    if (parsed.data.body === comment.body) {
      setEditingId(null);
      return;
    }

    updateMutation.mutate({ commentId: comment.id, body: parsed.data.body });
  };

  const comments = commentsQuery.data?.items ?? [];
  const pagination = commentsQuery.data?.pagination;
  const mutationError = createMutation.error ?? updateMutation.error ?? deleteMutation.error;

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2">
            <MessageSquare className="h-4 w-4 text-accent-hover" />
            <span>Discussion &amp; Comments</span>
            <Badge tone="neutral" className="font-mono text-[10px]">
              {pagination?.total ?? 0}
            </Badge>
          </CardTitle>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              className="h-7 px-2.5 text-[11px]"
              disabled={(pagination?.total ?? comments.length) === 0}
              loading={summarizeMutation.isPending}
              leftIcon={<Sparkles className="h-3 w-3 text-accent-hover" />}
              onClick={() => summarizeMutation.mutate()}
            >
              Summarize Thread
            </Button>

            <button
              type="button"
              onClick={() => {
                setPage(1);
                setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"));
              }}
              className="inline-flex h-7 items-center gap-1.5 rounded-full border border-border-subtle bg-sidebar px-2.5 text-[11px] text-txt-secondary transition-colors hover:border-border-strong hover:text-txt-primary"
            >
              <ArrowUpDown className="h-3 w-3 text-txt-muted" />
              <span>{sortOrder === "asc" ? "Oldest first" : "Newest first"}</span>
            </button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {summarizeMutation.isError ? (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-xl border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger"
          >
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            <span>{getApiErrorMessage(summarizeMutation.error)}</span>
          </div>
        ) : null}

        {summaryData ? (
          <AiCallout
            icon={Sparkles}
            lead={`Discussion Summary (${summaryData.commentCount} comments)`}
          >
            <div className="mt-2 space-y-2.5 text-xs text-txt-secondary">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Badge tone="accent" className="text-[10px]">
                    {summaryData.telemetry.model}
                  </Badge>
                  <Badge tone="neutral" className="font-mono text-[10px]">
                    {summaryData.method}
                  </Badge>
                </div>
                <button
                  type="button"
                  onClick={() => setSummaryData(null)}
                  className="text-[11px] text-txt-muted hover:text-txt-primary"
                >
                  Dismiss
                </button>
              </div>

              <div>
                <p className="text-[11px] font-medium text-txt-primary">Main Problem</p>
                <p className="mt-0.5 leading-relaxed">{summaryData.summary.mainProblem}</p>
              </div>

              {summaryData.summary.importantFindings.length > 0 ? (
                <div>
                  <p className="text-[11px] font-medium text-txt-primary">Important Findings</p>
                  <ul className="mt-0.5 list-disc space-y-0.5 pl-4">
                    {summaryData.summary.importantFindings.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {summaryData.summary.decisions.length > 0 ? (
                <div>
                  <p className="text-[11px] font-medium text-txt-primary">Decisions</p>
                  <ul className="mt-0.5 list-disc space-y-0.5 pl-4">
                    {summaryData.summary.decisions.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {summaryData.summary.outstandingQuestions.length > 0 ? (
                <div>
                  <p className="text-[11px] font-medium text-txt-primary">Outstanding Questions</p>
                  <ul className="mt-0.5 list-disc space-y-0.5 pl-4">
                    {summaryData.summary.outstandingQuestions.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {summaryData.summary.suggestedNextActions.length > 0 ? (
                <div>
                  <p className="text-[11px] font-medium text-txt-primary">Suggested Next Actions</p>
                  <ul className="mt-0.5 list-disc space-y-0.5 pl-4">
                    {summaryData.summary.suggestedNextActions.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          </AiCallout>
        ) : null}
        {mutationError ? (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-xl border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger"
          >
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            <span>{getApiErrorMessage(mutationError)}</span>
          </div>
        ) : null}

        {commentsQuery.isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        ) : commentsQuery.isError ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-xs text-danger">
            <span>{getApiErrorMessage(commentsQuery.error)}</span>
            <Button
              size="sm"
              variant="secondary"
              leftIcon={<RefreshCw className="h-3 w-3" />}
              onClick={() => void commentsQuery.refetch()}
            >
              Retry
            </Button>
          </div>
        ) : comments.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border-subtle bg-sidebar/50 px-4 py-6 text-center text-xs text-txt-muted">
            No comments on {issueKey} yet. Start the engineering discussion below.
          </div>
        ) : (
          <ul className="space-y-3">
            {comments.map((comment) => {
              const isAuthor = comment.authorId === user?.id;
              const canDelete = isAuthor || isAdminOrManager;
              const isEditing = editingId === comment.id;
              const isConfirmingDelete = confirmDeleteId === comment.id;

              return (
                <li
                  key={comment.id}
                  className="rounded-inner border border-border-subtle bg-sidebar/70 p-3.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
                    <div className="flex items-center gap-2">
                      <Avatar name={comment.authorName} size="sm" />
                      <span className="font-medium text-txt-primary">{comment.authorName}</span>
                      {isAuthor ? (
                        <Badge tone="accent" className="text-[10px]">
                          You
                        </Badge>
                      ) : null}
                      {comment.editedAt ? (
                        <span
                          title={`Edited ${formatCommentTimestamp(comment.editedAt)}`}
                          className="text-[10px] text-txt-muted"
                        >
                          (edited)
                        </span>
                      ) : null}
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] text-txt-muted">
                        {formatCommentTimestamp(comment.createdAt)}
                      </span>

                      {isAuthor && !isEditing ? (
                        <button
                          type="button"
                          aria-label="Edit comment"
                          onClick={() => startEditing(comment)}
                          className="rounded-md p-1 text-txt-muted transition-colors hover:bg-elevated hover:text-txt-primary"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                      ) : null}

                      {canDelete && !isEditing ? (
                        isConfirmingDelete ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              aria-label="Confirm delete comment"
                              disabled={deleteMutation.isPending}
                              onClick={() => deleteMutation.mutate(comment.id)}
                              className="inline-flex items-center gap-1 rounded-md bg-danger/20 px-2 py-0.5 text-[11px] font-medium text-danger hover:bg-danger/30 disabled:opacity-60"
                            >
                              <Check className="h-3 w-3" />
                              <span>Confirm</span>
                            </button>
                            <button
                              type="button"
                              aria-label="Cancel delete comment"
                              onClick={() => setConfirmDeleteId(null)}
                              className="rounded-md p-1 text-txt-muted hover:bg-elevated hover:text-txt-primary"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            aria-label="Delete comment"
                            onClick={() => setConfirmDeleteId(comment.id)}
                            className="rounded-md p-1 text-txt-muted transition-colors hover:bg-danger/15 hover:text-danger"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )
                      ) : null}
                    </div>
                  </div>

                  {isEditing ? (
                    <div className="space-y-2 pt-1">
                      <textarea
                        rows={3}
                        value={editDraft}
                        onChange={(e) => {
                          setEditDraft(e.target.value);
                          if (editValidationError) setEditValidationError(null);
                        }}
                        className="w-full rounded-xl border border-border-focus bg-surface p-2.5 text-xs leading-relaxed text-txt-primary focus:outline-none"
                      />
                      {editValidationError ? (
                        <p className="text-[11px] text-danger">{editValidationError}</p>
                      ) : null}
                      <div className="flex items-center gap-2">
                        <Button
                          size="sm"
                          variant="primary"
                          loading={updateMutation.isPending}
                          onClick={() => handleSaveEdit(comment)}
                        >
                          Save
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={updateMutation.isPending}
                          onClick={() => {
                            setEditingId(null);
                            setEditValidationError(null);
                          }}
                        >
                          Cancel
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <p className="whitespace-pre-line leading-relaxed text-txt-secondary">
                      {comment.body}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {pagination && pagination.totalPages > 1 ? (
          <div className="flex items-center justify-between border-t border-border-subtle pt-3 text-xs text-txt-muted">
            <span className="font-mono text-[11px]">
              Page {pagination.page} of {pagination.totalPages}
            </span>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="secondary"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={page >= pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        ) : null}

        {isArchived ? (
          <div className="rounded-xl border border-warning/30 bg-warning/10 px-3.5 py-2.5 text-xs text-warning">
            This issue is archived. Restore it before posting new comments.
          </div>
        ) : (
          <form
            onSubmit={handleSubmit((values) => createMutation.mutate(values))}
            className="space-y-2.5 border-t border-border-subtle pt-4"
          >
            <label
              htmlFor="new-comment-body"
              className="block text-xs font-medium text-txt-secondary"
            >
              Add a comment
            </label>
            <textarea
              id="new-comment-body"
              rows={3}
              placeholder="Share reproduction details, root cause notes, or review feedback... (Ctrl+Enter to post)"
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                  e.preventDefault();
                  void handleSubmit((values) => createMutation.mutate(values))();
                }
              }}
              {...register("body")}
              className="w-full rounded-xl border border-border-subtle bg-sidebar p-3 text-xs leading-relaxed text-txt-primary placeholder:text-txt-muted focus:border-border-focus focus:outline-none"
            />
            {errors.body?.message ? (
              <p className="text-[11px] text-danger">{errors.body.message}</p>
            ) : null}
            <div className="flex items-center justify-end">
              <Button
                type="submit"
                size="sm"
                variant="primary"
                leftIcon={<Send className="h-3.5 w-3.5" />}
                loading={createMutation.isPending}
              >
                Post comment
              </Button>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
