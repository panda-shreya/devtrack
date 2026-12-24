"use client";

import {
  ISSUE_CATEGORIES,
  ISSUE_PRIORITIES,
  ISSUE_SEVERITIES,
  ISSUE_STATUSES,
  ISSUE_TYPES,
  type IssueCategory,
  type IssuePriority,
  type IssueSeverity,
  type IssueStatus,
  type IssueType,
} from "@devtrack/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  Calendar,
  CircleDot,
  Clock,
  CopyCheck,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Sparkles,
  X,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useWorkspaceContext } from "@/components/layout/workspace-shell";
import { AiCallout } from "@/components/ui/ai-callout";
import { Avatar } from "@/components/ui/avatar";
import { Badge, PriorityBadge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { CardSkeleton, Skeleton } from "@/components/ui/skeleton";
import { categorizeIssue, findDuplicateIssues } from "@/lib/api/ai.api";
import {
  archiveIssue,
  getIssueByRef,
  listIssueActivities,
  restoreIssue,
  updateIssue,
  type UpdateIssuePayload,
} from "@/lib/api/issues.api";
import { listWorkspaceMembers } from "@/lib/api/workspaces.api";
import { getApiErrorMessage } from "@/lib/api-client";
import { describeActivityAction } from "@/lib/format-activity";
import type { CategorizeIssueResponseDto, FindDuplicatesResponseDto } from "@/lib/types";
import { useAuth } from "@/providers/app-providers";
import { DUPLICATE_THRESHOLD_OPTIONS, DuplicateMatchesPanel } from "./duplicate-matches-panel";
import { IssueAttachmentsPanel } from "./issue-attachments-panel";
import { IssueCommentsPanel } from "./issue-comments-panel";
import { IssuePrioritizationCard } from "./issue-prioritization-card";

function formatTimestamp(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleString("en-US", {
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function IssueDetailView({ issueKey }: { issueKey: string }) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { activeWorkspace } = useWorkspaceContext();
  const workspaceId = activeWorkspace?.id ?? "";
  const isAdminOrManager = activeWorkspace?.role === "ADMIN" || activeWorkspace?.role === "MANAGER";

  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState("");
  const [editingDesc, setEditingDesc] = useState(false);
  const [descDraft, setDescDraft] = useState("");
  const [newLabel, setNewLabel] = useState("");
  const [catSuggestion, setCatSuggestion] = useState<CategorizeIssueResponseDto | null>(null);
  const [dupResult, setDupResult] = useState<FindDuplicatesResponseDto | null>(null);
  const [dupThreshold, setDupThreshold] = useState<number>(0.72);

  const issueQuery = useQuery({
    queryKey: ["issue-detail", workspaceId, issueKey],
    queryFn: () => getIssueByRef(workspaceId, issueKey),
    enabled: workspaceId.length > 0,
  });

  const activitiesQuery = useQuery({
    queryKey: ["issue-activities", workspaceId, issueKey],
    queryFn: () => listIssueActivities(workspaceId, issueKey),
    enabled: workspaceId.length > 0 && Boolean(issueQuery.data),
  });

  const membersQuery = useQuery({
    queryKey: ["workspace-members", workspaceId],
    queryFn: () => listWorkspaceMembers(workspaceId),
    enabled: workspaceId.length > 0,
  });

  const issue = issueQuery.data;

  const invalidateIssueCaches = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["issue-detail", workspaceId, issueKey] }),
      queryClient.invalidateQueries({ queryKey: ["issue-activities", workspaceId, issueKey] }),
      queryClient.invalidateQueries({ queryKey: ["issues", workspaceId] }),
      queryClient.invalidateQueries({ queryKey: ["workspace-labels", workspaceId] }),
    ]);
  };

  const updateMutation = useMutation({
    mutationFn: (payload: UpdateIssuePayload) => updateIssue(workspaceId, issue?.id ?? "", payload),
    onSuccess: invalidateIssueCaches,
  });

  const archiveMutation = useMutation({
    mutationFn: () => archiveIssue(workspaceId, issue?.id ?? ""),
    onSuccess: invalidateIssueCaches,
  });

  const restoreMutation = useMutation({
    mutationFn: () => restoreIssue(workspaceId, issue?.id ?? ""),
    onSuccess: invalidateIssueCaches,
  });

  const categorizeMutation = useMutation({
    mutationFn: () =>
      categorizeIssue(workspaceId, {
        projectId: issue?.projectId,
        title: issue?.title ?? "",
        description: issue?.description ?? "",
        issueType: issue?.type,
        labels: issue?.labels.map((label) => label.name) ?? [],
      }),
    onSuccess: (res) => setCatSuggestion(res),
  });

  const duplicateScanMutation = useMutation({
    mutationFn: () =>
      findDuplicateIssues(workspaceId, {
        excludeIssueId: issue?.id,
        title: issue?.title ?? "",
        description: issue?.description ?? "",
        threshold: dupThreshold,
        limit: 5,
      }),
    onSuccess: (res) => setDupResult(res),
  });

  if (issueQuery.isLoading) {
    return (
      <section className="mx-auto max-w-6xl space-y-5">
        <Skeleton className="h-8 w-64" />
        <div className="grid gap-5 lg:grid-cols-3">
          <div className="space-y-4 lg:col-span-2">
            <CardSkeleton />
            <CardSkeleton />
          </div>
          <CardSkeleton />
        </div>
      </section>
    );
  }

  if (issueQuery.isError) {
    return (
      <section className="mx-auto max-w-4xl py-8">
        <EmptyState
          icon={AlertTriangle}
          title={`Unable to load issue ${issueKey}`}
          description={getApiErrorMessage(issueQuery.error)}
          action={
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                onClick={() => void issueQuery.refetch()}
              >
                Retry
              </Button>
              <Link
                href="/issues"
                className="text-xs font-medium text-accent-hover hover:underline"
              >
                Back to Issues
              </Link>
            </div>
          }
        />
      </section>
    );
  }

  if (!issue) {
    return (
      <section className="mx-auto max-w-4xl py-8">
        <EmptyState
          icon={CircleDot}
          title={`Issue ${issueKey} not found`}
          description="This issue does not exist in the active workspace."
          action={
            <Link
              href="/issues"
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/20 bg-gradient-to-b from-[#a594ff] to-[#7b61ff] px-4 text-xs font-medium text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to Issues</span>
            </Link>
          }
        />
      </section>
    );
  }

  const canEditIssue =
    isAdminOrManager || issue.reporterId === user?.id || issue.assigneeId === user?.id;
  const members = membersQuery.data ?? [];
  const activities = activitiesQuery.data ?? [];

  const handleSaveTitle = () => {
    const trimmed = titleDraft.trim();
    if (trimmed.length >= 3 && trimmed !== issue.title) {
      updateMutation.mutate({ title: trimmed });
    }
    setEditingTitle(false);
  };

  const handleSaveDescription = () => {
    const trimmed = descDraft.trim();
    if (trimmed !== issue.description) {
      updateMutation.mutate({ description: trimmed });
    }
    setEditingDesc(false);
  };

  const handleAddLabel = () => {
    const normalized = newLabel.trim().toLowerCase();
    if (!normalized) return;
    const currentNames = issue.labels.map((l) => l.name);
    if (!currentNames.includes(normalized)) {
      updateMutation.mutate({ labels: [...currentNames, normalized] });
    }
    setNewLabel("");
  };

  const handleRemoveLabel = (nameToRemove: string) => {
    updateMutation.mutate({
      labels: issue.labels.map((l) => l.name).filter((name) => name !== nameToRemove),
    });
  };

  const mutationError = updateMutation.error ?? archiveMutation.error ?? restoreMutation.error;

  return (
    <section className="mx-auto max-w-6xl space-y-5">
      {/* Breadcrumb + Archive controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-txt-muted">
          <Link
            href="/issues"
            className="inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-surface px-3 py-1.5 text-txt-secondary hover:border-border-strong hover:text-txt-primary"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Issues</span>
          </Link>
          <span>/</span>
          <span className="font-mono text-txt-primary">{issue.key}</span>
          {issue.archivedAt ? <Badge tone="warning">ARCHIVED</Badge> : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={issue.status} />
          <PriorityBadge priority={issue.priority} />
          {isAdminOrManager ? (
            issue.archivedAt ? (
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                loading={restoreMutation.isPending}
                onClick={() => restoreMutation.mutate()}
              >
                Restore
              </Button>
            ) : (
              <Button
                variant="danger"
                size="sm"
                leftIcon={<Archive className="h-3.5 w-3.5" />}
                loading={archiveMutation.isPending}
                onClick={() => archiveMutation.mutate()}
              >
                Archive
              </Button>
            )
          ) : null}
        </div>
      </div>

      {mutationError ? (
        <div className="rounded-xl border border-danger-border bg-danger-bg px-4 py-2.5 text-xs text-danger">
          {getApiErrorMessage(mutationError)}
        </div>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-3">
        {/* Main Column: Title, Description, Activity & Day 19 Comments notice */}
        <div className="space-y-5 lg:col-span-2">
          <Card>
            <CardContent className="space-y-4">
              {editingTitle ? (
                <div className="space-y-2">
                  <input
                    type="text"
                    value={titleDraft}
                    onChange={(e) => setTitleDraft(e.target.value)}
                    aria-label="Issue title"
                    className="w-full rounded-xl border border-border-focus bg-sidebar px-3 py-2 text-lg font-medium text-txt-primary focus:outline-none"
                  />
                  <div className="flex items-center gap-2">
                    <Button size="sm" variant="primary" onClick={handleSaveTitle}>
                      Save
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setEditingTitle(false)}>
                      Cancel
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex items-start justify-between gap-3">
                  <h1 className="text-xl font-medium tracking-tight text-txt-primary">
                    {issue.title}
                  </h1>
                  {canEditIssue ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      leftIcon={<Pencil className="h-3.5 w-3.5" />}
                      onClick={() => {
                        setTitleDraft(issue.title);
                        setEditingTitle(true);
                      }}
                    >
                      Edit
                    </Button>
                  ) : null}
                </div>
              )}

              <div className="border-t border-border-subtle pt-4">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-medium text-txt-secondary">Description</span>
                  {canEditIssue && !editingDesc ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setDescDraft(issue.description);
                        setEditingDesc(true);
                      }}
                    >
                      Edit description
                    </Button>
                  ) : null}
                </div>

                {editingDesc ? (
                  <div className="space-y-2.5">
                    <textarea
                      rows={6}
                      value={descDraft}
                      onChange={(e) => setDescDraft(e.target.value)}
                      className="w-full rounded-xl border border-border-focus bg-sidebar p-3 text-xs leading-relaxed text-txt-primary focus:outline-none"
                    />
                    <div className="flex items-center gap-2">
                      <Button size="sm" variant="primary" onClick={handleSaveDescription}>
                        Save description
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setEditingDesc(false)}>
                        Cancel
                      </Button>
                    </div>
                  </div>
                ) : (
                  <p className="whitespace-pre-line text-xs leading-relaxed text-txt-secondary">
                    {issue.description || "No description provided yet."}
                  </p>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Semantic Duplicate Detection Card */}
          <Card>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2">
                <CopyCheck className="h-4 w-4 text-accent-hover" />
                Potential Duplicates
              </CardTitle>
              <div className="flex items-center gap-2">
                <select
                  aria-label="Issue duplicate similarity threshold"
                  value={dupThreshold}
                  onChange={(e) => setDupThreshold(Number(e.target.value))}
                  className="h-7 rounded-lg border border-border-subtle bg-sidebar px-2 text-[11px] text-txt-secondary focus:outline-none"
                >
                  {DUPLICATE_THRESHOLD_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <Button
                  size="sm"
                  variant="secondary"
                  loading={duplicateScanMutation.isPending}
                  leftIcon={<Sparkles className="h-3.5 w-3.5 text-accent-hover" />}
                  onClick={() => duplicateScanMutation.mutate()}
                >
                  Scan Workspace
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {dupResult || duplicateScanMutation.isPending || duplicateScanMutation.isError ? (
                <DuplicateMatchesPanel
                  result={dupResult}
                  isLoading={duplicateScanMutation.isPending}
                  errorMessage={
                    duplicateScanMutation.isError
                      ? getApiErrorMessage(duplicateScanMutation.error)
                      : undefined
                  }
                />
              ) : (
                <p className="text-xs text-txt-muted">
                  Run a semantic similarity scan against existing workspace issues using pgvector
                  cosine embeddings. Matches require human review and are never auto-merged.
                </p>
              )}
            </CardContent>
          </Card>

          {/* Activity History Card */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-accent-hover" />
                Activity History
              </CardTitle>
            </CardHeader>
            <CardContent>
              {activitiesQuery.isLoading ? (
                <div className="space-y-2">
                  <Skeleton className="h-8 w-full" />
                  <Skeleton className="h-8 w-full" />
                </div>
              ) : activities.length === 0 ? (
                <p className="text-xs text-txt-muted">No recorded activity yet.</p>
              ) : (
                <ul className="space-y-3">
                  {activities.map((act) => (
                    <li
                      key={act.id}
                      className="flex items-start justify-between gap-3 border-b border-border-subtle pb-2.5 last:border-none last:pb-0 text-xs"
                    >
                      <div className="flex items-center gap-2.5">
                        <Avatar name={act.actorName} size="sm" />
                        <div>
                          <span className="font-medium text-txt-primary">{act.actorName}</span>{" "}
                          <span className="text-txt-secondary">
                            {describeActivityAction(act.action, act.metadata, issue.key)}
                          </span>
                        </div>
                      </div>
                      <span className="shrink-0 font-mono text-[11px] text-txt-muted">
                        {formatTimestamp(act.createdAt)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          {/* Attachments (Day 20 Object Storage & Signed Downloads) */}
          <IssueAttachmentsPanel
            workspaceId={workspaceId}
            issueKey={issue.key}
            isArchived={Boolean(issue.archivedAt)}
          />

          {/* Discussion & Comments (Day 19 PostgreSQL persistence) */}
          <IssueCommentsPanel
            workspaceId={workspaceId}
            issueKey={issue.key}
            isArchived={Boolean(issue.archivedAt)}
          />
        </div>

        {/* Right Sidebar: Live Issue Properties & Labels */}
        <div className="space-y-5">
          <Card>
            <CardHeader>
              <CardTitle>Properties</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3.5 text-xs">
              <div className="space-y-1">
                <label htmlFor="detail-status" className="block text-[11px] text-txt-muted">
                  Status
                </label>
                <select
                  id="detail-status"
                  value={issue.status}
                  disabled={!canEditIssue || updateMutation.isPending}
                  onChange={(e) => updateMutation.mutate({ status: e.target.value as IssueStatus })}
                  className="h-9 w-full rounded-xl border border-border-subtle bg-sidebar px-2.5 text-xs text-txt-primary focus:border-border-focus focus:outline-none disabled:opacity-60"
                >
                  {ISSUE_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label htmlFor="detail-priority" className="block text-[11px] text-txt-muted">
                    Priority
                  </label>
                  <select
                    id="detail-priority"
                    value={issue.priority}
                    disabled={!canEditIssue || updateMutation.isPending}
                    onChange={(e) =>
                      updateMutation.mutate({ priority: e.target.value as IssuePriority })
                    }
                    className="h-9 w-full rounded-xl border border-border-subtle bg-sidebar px-2.5 text-xs text-txt-primary focus:border-border-focus focus:outline-none disabled:opacity-60"
                  >
                    {ISSUE_PRIORITIES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label htmlFor="detail-severity" className="block text-[11px] text-txt-muted">
                    Severity
                  </label>
                  <select
                    id="detail-severity"
                    value={issue.severity}
                    disabled={!canEditIssue || updateMutation.isPending}
                    onChange={(e) =>
                      updateMutation.mutate({ severity: e.target.value as IssueSeverity })
                    }
                    className="h-9 w-full rounded-xl border border-border-subtle bg-sidebar px-2.5 text-xs text-txt-primary focus:border-border-focus focus:outline-none disabled:opacity-60"
                  >
                    {ISSUE_SEVERITIES.map((sev) => (
                      <option key={sev} value={sev}>
                        {sev}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="detail-type" className="block text-[11px] text-txt-muted">
                  Type
                </label>
                <select
                  id="detail-type"
                  value={issue.type}
                  disabled={!canEditIssue || updateMutation.isPending}
                  onChange={(e) => updateMutation.mutate({ type: e.target.value as IssueType })}
                  className="h-9 w-full rounded-xl border border-border-subtle bg-sidebar px-2.5 text-xs text-txt-primary focus:border-border-focus focus:outline-none disabled:opacity-60"
                >
                  {ISSUE_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="detail-assignee" className="block text-[11px] text-txt-muted">
                  Assignee
                </label>
                <select
                  id="detail-assignee"
                  value={issue.assigneeId ?? ""}
                  disabled={!canEditIssue || updateMutation.isPending}
                  onChange={(e) =>
                    updateMutation.mutate({
                      assigneeId: e.target.value.length > 0 ? e.target.value : null,
                    })
                  }
                  className="h-9 w-full rounded-xl border border-border-subtle bg-sidebar px-2.5 text-xs text-txt-primary focus:border-border-focus focus:outline-none disabled:opacity-60"
                >
                  <option value="">Unassigned</option>
                  {members.map((m) => (
                    <option key={m.userId} value={m.userId}>
                      {m.user.name} ({m.role})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="detail-due-date"
                  className="flex items-center gap-1.5 text-[11px] text-txt-muted"
                >
                  <Calendar className="h-3 w-3" />
                  <span>Due Date</span>
                </label>
                <input
                  id="detail-due-date"
                  type="date"
                  value={issue.dueDate ? issue.dueDate.slice(0, 10) : ""}
                  disabled={!canEditIssue || updateMutation.isPending}
                  onChange={(e) =>
                    updateMutation.mutate({
                      dueDate:
                        e.target.value.length > 0 ? new Date(e.target.value).toISOString() : null,
                    })
                  }
                  className="h-9 w-full rounded-xl border border-border-subtle bg-sidebar px-2.5 text-xs text-txt-primary focus:border-border-focus focus:outline-none disabled:opacity-60"
                />
              </div>

              <div className="space-y-2 border-t border-border-subtle pt-3">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="detail-ai-category" className="text-[11px] text-txt-muted">
                    Category
                  </label>
                  {canEditIssue ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-6 px-2 text-[11px]"
                      loading={categorizeMutation.isPending}
                      leftIcon={<Sparkles className="h-3 w-3 text-accent-hover" />}
                      onClick={() => categorizeMutation.mutate()}
                    >
                      AI Suggest
                    </Button>
                  ) : null}
                </div>

                <select
                  id="detail-ai-category"
                  value={issue.aiCategory ?? ""}
                  disabled={!canEditIssue || updateMutation.isPending}
                  onChange={(e) =>
                    updateMutation.mutate({
                      aiCategory:
                        e.target.value.length > 0 ? (e.target.value as IssueCategory) : null,
                    })
                  }
                  className="h-9 w-full rounded-xl border border-border-subtle bg-sidebar px-2.5 text-xs text-txt-primary focus:border-border-focus focus:outline-none disabled:opacity-60"
                >
                  <option value="">Uncategorized</option>
                  {ISSUE_CATEGORIES.map((category) => (
                    <option key={category} value={category}>
                      {category}
                    </option>
                  ))}
                </select>

                {categorizeMutation.isError ? (
                  <p className="text-[11px] text-danger">
                    {getApiErrorMessage(categorizeMutation.error)}
                  </p>
                ) : null}

                {catSuggestion ? (
                  <AiCallout
                    icon={Sparkles}
                    lead={`Suggested: ${catSuggestion.prediction.category}`}
                  >
                    <div className="mt-1.5 space-y-2 text-[11px] text-txt-secondary">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge tone="accent" className="text-[10px]">
                          {Math.round(catSuggestion.prediction.confidence * 100)}% confidence
                        </Badge>
                        <Badge tone="neutral" className="font-mono text-[10px]">
                          {catSuggestion.method}
                        </Badge>
                      </div>
                      <p>{catSuggestion.prediction.reasoning}</p>
                      <div className="flex items-center gap-1.5 pt-0.5">
                        <Button
                          size="sm"
                          variant="primary"
                          className="h-7 px-2.5 text-[11px]"
                          loading={updateMutation.isPending}
                          onClick={() => {
                            updateMutation.mutate(
                              { aiCategory: catSuggestion.prediction.category },
                              { onSuccess: () => setCatSuggestion(null) },
                            );
                          }}
                        >
                          Apply
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 px-2 text-[11px]"
                          onClick={() => setCatSuggestion(null)}
                        >
                          Dismiss
                        </Button>
                      </div>
                    </div>
                  </AiCallout>
                ) : null}
              </div>

              <div className="space-y-1.5 border-t border-border-subtle pt-3">
                <span className="block text-[11px] text-txt-muted">Labels</span>
                <div className="flex flex-wrap gap-1.5">
                  {issue.labels.length === 0 ? (
                    <span className="text-[11px] text-txt-muted">No labels</span>
                  ) : (
                    issue.labels.map((label) => (
                      <Badge key={label.id} tone="neutral" className="gap-1 font-mono">
                        #{label.name}
                        {canEditIssue ? (
                          <button
                            type="button"
                            aria-label={`Remove label ${label.name}`}
                            onClick={() => handleRemoveLabel(label.name)}
                            className="ml-0.5 text-txt-muted hover:text-txt-primary"
                          >
                            <X className="h-2.5 w-2.5" />
                          </button>
                        ) : null}
                      </Badge>
                    ))
                  )}
                </div>

                {canEditIssue ? (
                  <div className="flex items-center gap-1.5 pt-1">
                    <input
                      type="text"
                      value={newLabel}
                      onChange={(e) => setNewLabel(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleAddLabel();
                        }
                      }}
                      placeholder="Add label..."
                      className="h-8 flex-1 rounded-xl border border-border-subtle bg-sidebar px-2.5 text-xs text-txt-primary placeholder:text-txt-muted focus:border-border-focus focus:outline-none"
                    />
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={handleAddLabel}
                      aria-label="Add label"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ) : null}
              </div>

              <div className="space-y-1.5 border-t border-border-subtle pt-3 text-[11px] text-txt-muted">
                <div className="flex items-center justify-between">
                  <span>Reporter</span>
                  <span className="text-txt-secondary">{issue.reporterName}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Created</span>
                  <span className="font-mono">{formatTimestamp(issue.createdAt)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Updated</span>
                  <span className="font-mono">{formatTimestamp(issue.updatedAt)}</span>
                </div>
              </div>
            </CardContent>
          </Card>

          <IssuePrioritizationCard
            workspaceId={workspaceId}
            issueId={issue.id}
            currentPriority={issue.priority}
            canEditIssue={canEditIssue}
            isApplyingPriority={updateMutation.isPending}
            onApplyRecommendedPriority={(priority) => updateMutation.mutate({ priority })}
          />
        </div>
      </div>
    </section>
  );
}
