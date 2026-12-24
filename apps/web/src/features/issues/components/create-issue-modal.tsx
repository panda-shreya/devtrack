"use client";

import {
  ISSUE_CATEGORIES,
  ISSUE_PRIORITIES,
  ISSUE_SEVERITIES,
  ISSUE_STATUSES,
  ISSUE_TYPES,
} from "@devtrack/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Sparkles, CopyCheck } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { useWorkspaceContext } from "@/components/layout/workspace-shell";
import { AiCallout } from "@/components/ui/ai-callout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { categorizeIssue, findDuplicateIssues } from "@/lib/api/ai.api";
import { createIssue, parseLabelsText } from "@/lib/api/issues.api";
import { listWorkspaceMembers } from "@/lib/api/workspaces.api";
import { getApiErrorMessage } from "@/lib/api-client";
import { createIssueApiSchema, type CreateIssueApiFormValues } from "@/lib/schemas";
import type {
  CategorizeIssueResponseDto,
  FindDuplicatesResponseDto,
  ProjectDto,
} from "@/lib/types";
import { useAuth } from "@/providers/app-providers";
import { DUPLICATE_THRESHOLD_OPTIONS, DuplicateMatchesPanel } from "./duplicate-matches-panel";

export function CreateIssueModal({
  workspaceId,
  projects,
  open,
  onClose,
}: {
  workspaceId: string;
  projects: readonly ProjectDto[];
  open: boolean;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { activeWorkspace } = useWorkspaceContext();
  const canAssignOthers = activeWorkspace?.role === "ADMIN" || activeWorkspace?.role === "MANAGER";

  const membersQuery = useQuery({
    queryKey: ["workspace-members", workspaceId],
    queryFn: () => listWorkspaceMembers(workspaceId),
    enabled: open && workspaceId.length > 0,
  });

  const defaultProjectId = projects[0]?.id ?? "";
  const [aiSuggestion, setAiSuggestion] = useState<CategorizeIssueResponseDto | null>(null);
  const [dupResult, setDupResult] = useState<FindDuplicatesResponseDto | null>(null);
  const [dupThreshold, setDupThreshold] = useState<number>(0.72);

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors },
  } = useForm<CreateIssueApiFormValues>({
    resolver: zodResolver(createIssueApiSchema),
    defaultValues: {
      projectId: defaultProjectId,
      title: "",
      description: "",
      type: "BUG",
      status: "TODO",
      priority: "MEDIUM",
      severity: "MEDIUM",
      aiCategory: "",
      assigneeId: "",
      dueDate: "",
      labelsText: "",
    },
  });

  const categorizeMutation = useMutation({
    mutationFn: () => {
      const title = watch("title").trim();
      const description = watch("description").trim();
      const projectId = watch("projectId");
      const issueType = watch("type");
      const labels = parseLabelsText(watch("labelsText"));
      return categorizeIssue(workspaceId, {
        projectId: projectId || undefined,
        title,
        description,
        issueType,
        labels,
      });
    },
    onSuccess: (res) => {
      setAiSuggestion(res);
      setValue("aiCategory", res.prediction.category, { shouldDirty: true });
    },
  });

  const duplicateCheckMutation = useMutation({
    mutationFn: () =>
      findDuplicateIssues(workspaceId, {
        title: watch("title").trim(),
        description: watch("description").trim(),
        threshold: dupThreshold,
        limit: 5,
      }),
    onSuccess: (res) => setDupResult(res),
  });

  const {
    mutate,
    reset: resetMutation,
    isPending,
    isError,
    error,
  } = useMutation({
    mutationFn: (values: CreateIssueApiFormValues) => createIssue(workspaceId, values),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["issues", workspaceId] }),
        queryClient.invalidateQueries({ queryKey: ["projects", workspaceId] }),
      ]);
      onClose();
    },
  });

  useEffect(() => {
    if (open) {
      setAiSuggestion(null);
      setDupResult(null);
      categorizeMutation.reset();
      duplicateCheckMutation.reset();
      resetMutation();
      reset({
        projectId: projects[0]?.id ?? "",
        title: "",
        description: "",
        type: "BUG",
        status: "TODO",
        priority: "MEDIUM",
        severity: "MEDIUM",
        aiCategory: "",
        assigneeId: "",
        dueDate: "",
        labelsText: "",
      });
    }
  }, [open, projects, reset, resetMutation]);

  const memberOptions = canAssignOthers
    ? (membersQuery.data ?? [])
    : (membersQuery.data ?? []).filter((m) => m.userId === user?.id);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Create New Issue"
      description="Persists directly to PostgreSQL via POST /api/v1/workspaces/:workspaceId/issues."
      maxWidthClass="max-w-xl"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="create-issue-form"
            variant="primary"
            disabled={projects.length === 0}
            loading={isPending}
          >
            Create Issue
          </Button>
        </>
      }
    >
      {projects.length === 0 ? (
        <div className="space-y-3 rounded-inner border border-border-subtle bg-elevated p-4 text-xs text-txt-secondary">
          <p>Create a project in this workspace before creating issues.</p>
          <Link
            href="/projects"
            onClick={onClose}
            className="inline-block font-medium text-accent-hover hover:underline"
          >
            Go to Projects &rarr;
          </Link>
        </div>
      ) : (
        <form
          id="create-issue-form"
          onSubmit={handleSubmit((values) => mutate(values))}
          className="space-y-4"
        >
          {isError ? (
            <div className="rounded-xl border border-danger-border bg-danger-bg px-3 py-2 text-xs text-danger">
              {getApiErrorMessage(error)}
            </div>
          ) : null}

          <Input
            label="Title"
            placeholder="e.g. Prevent stale cache read after issue status update"
            {...register("title")}
            {...(errors.title?.message ? { error: errors.title.message } : {})}
          />

          <div className="space-y-1.5">
            <label
              htmlFor="create-issue-desc"
              className="block text-xs font-medium tracking-tight text-txt-secondary"
            >
              Description
            </label>
            <textarea
              id="create-issue-desc"
              rows={4}
              placeholder="Describe reproduction context, expected behavior, and technical notes..."
              className={`w-full rounded-xl border bg-sidebar p-3 text-xs text-txt-primary placeholder:text-txt-muted focus:border-border-focus focus:outline-none ${
                errors.description ? "border-danger" : "border-border-subtle"
              }`}
              {...register("description")}
            />
            {errors.description?.message ? (
              <p className="text-[11px] text-danger">{errors.description.message}</p>
            ) : null}
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <label
                htmlFor="issue-project"
                className="block text-xs font-medium text-txt-secondary"
              >
                Project
              </label>
              <select
                id="issue-project"
                className="h-9 w-full rounded-xl border border-border-subtle bg-sidebar px-2.5 text-xs text-txt-primary focus:border-border-focus focus:outline-none"
                {...register("projectId")}
              >
                {projects.map((project) => (
                  <option key={project.id} value={project.id}>
                    {project.key} — {project.name}
                  </option>
                ))}
              </select>
              {errors.projectId?.message ? (
                <p className="text-[11px] text-danger">{errors.projectId.message}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="issue-type" className="block text-xs font-medium text-txt-secondary">
                Type
              </label>
              <select
                id="issue-type"
                className="h-9 w-full rounded-xl border border-border-subtle bg-sidebar px-2.5 text-xs text-txt-primary focus:border-border-focus focus:outline-none"
                {...register("type")}
              >
                {ISSUE_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="issue-status"
                className="block text-xs font-medium text-txt-secondary"
              >
                Status
              </label>
              <select
                id="issue-status"
                className="h-9 w-full rounded-xl border border-border-subtle bg-sidebar px-2.5 text-xs text-txt-primary focus:border-border-focus focus:outline-none"
                {...register("status")}
              >
                {ISSUE_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <label
                htmlFor="issue-priority"
                className="block text-xs font-medium text-txt-secondary"
              >
                Priority
              </label>
              <select
                id="issue-priority"
                className="h-9 w-full rounded-xl border border-border-subtle bg-sidebar px-2.5 text-xs text-txt-primary focus:border-border-focus focus:outline-none"
                {...register("priority")}
              >
                {ISSUE_PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="issue-severity"
                className="block text-xs font-medium text-txt-secondary"
              >
                Severity
              </label>
              <select
                id="issue-severity"
                className="h-9 w-full rounded-xl border border-border-subtle bg-sidebar px-2.5 text-xs text-txt-primary focus:border-border-focus focus:outline-none"
                {...register("severity")}
              >
                {ISSUE_SEVERITIES.map((sev) => (
                  <option key={sev} value={sev}>
                    {sev}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="issue-assignee"
                className="block text-xs font-medium text-txt-secondary"
              >
                Assignee
              </label>
              <select
                id="issue-assignee"
                className="h-9 w-full rounded-xl border border-border-subtle bg-sidebar px-2.5 text-xs text-txt-primary focus:border-border-focus focus:outline-none"
                {...register("assigneeId")}
              >
                <option value="">Unassigned</option>
                {memberOptions.map((member) => (
                  <option key={member.userId} value={member.userId}>
                    {member.user.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Due Date"
              type="date"
              {...register("dueDate")}
              {...(errors.dueDate?.message ? { error: errors.dueDate.message } : {})}
            />
            <Input
              label="Labels (comma-separated)"
              placeholder="e.g. security, backend, api"
              {...register("labelsText")}
              {...(errors.labelsText?.message ? { error: errors.labelsText.message } : {})}
            />
          </div>

          <div className="space-y-2 rounded-xl border border-border-subtle bg-sidebar/70 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="issue-ai-category"
                className="block text-xs font-medium text-txt-secondary"
              >
                Category
              </label>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={watch("title").trim().length < 3}
                loading={categorizeMutation.isPending}
                leftIcon={<Sparkles className="h-3 w-3 text-accent-hover" />}
                onClick={() => categorizeMutation.mutate()}
              >
                Auto-Categorize
              </Button>
            </div>

            <select
              id="issue-ai-category"
              className="h-9 w-full rounded-xl border border-border-subtle bg-surface px-2.5 text-xs text-txt-primary focus:border-border-focus focus:outline-none"
              {...register("aiCategory")}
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

            {aiSuggestion ? (
              <AiCallout icon={Sparkles} lead={`Suggested: ${aiSuggestion.prediction.category}`}>
                <div className="mt-1 space-y-1 text-[11px] text-txt-secondary">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge tone="accent" className="text-[10px]">
                      {Math.round(aiSuggestion.prediction.confidence * 100)}% confidence
                    </Badge>
                    <Badge tone="neutral" className="font-mono text-[10px]">
                      {aiSuggestion.method}
                    </Badge>
                    {aiSuggestion.prediction.secondaryCategory ? (
                      <span className="text-txt-muted">
                        alt: {aiSuggestion.prediction.secondaryCategory}
                      </span>
                    ) : null}
                  </div>
                  <p>{aiSuggestion.prediction.reasoning}</p>
                </div>
              </AiCallout>
            ) : null}
          </div>

          <div className="space-y-2 rounded-xl border border-border-subtle bg-sidebar/70 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-txt-secondary">Duplicate Check</span>
              <div className="flex items-center gap-2">
                <select
                  aria-label="Duplicate similarity threshold"
                  value={dupThreshold}
                  onChange={(e) => setDupThreshold(Number(e.target.value))}
                  className="h-7 rounded-lg border border-border-subtle bg-surface px-2 text-[11px] text-txt-secondary focus:outline-none"
                >
                  {DUPLICATE_THRESHOLD_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={watch("title").trim().length < 3}
                  loading={duplicateCheckMutation.isPending}
                  leftIcon={<CopyCheck className="h-3 w-3 text-accent-hover" />}
                  onClick={() => duplicateCheckMutation.mutate()}
                >
                  Check Duplicates
                </Button>
              </div>
            </div>

            <DuplicateMatchesPanel
              result={dupResult}
              isLoading={duplicateCheckMutation.isPending}
              errorMessage={
                duplicateCheckMutation.isError
                  ? getApiErrorMessage(duplicateCheckMutation.error)
                  : undefined
              }
              onNavigateIssue={onClose}
            />
          </div>
        </form>
      )}
    </Modal>
  );
}
