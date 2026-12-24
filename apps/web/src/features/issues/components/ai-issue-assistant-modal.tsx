"use client";

import {
  ISSUE_CATEGORIES,
  ISSUE_PRIORITIES,
  ISSUE_SEVERITIES,
  ISSUE_STATUSES,
  ISSUE_TYPES,
  type IssueCategory,
} from "@devtrack/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CheckCircle2, CopyCheck, Sparkles } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { useWorkspaceContext } from "@/components/layout/workspace-shell";
import { AiCallout } from "@/components/ui/ai-callout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { findDuplicateIssues, generateIssueDraft } from "@/lib/api/ai.api";
import { createIssue } from "@/lib/api/issues.api";
import { listWorkspaceMembers } from "@/lib/api/workspaces.api";
import { getApiErrorMessage } from "@/lib/api-client";
import {
  aiDraftPromptSchema,
  createIssueApiSchema,
  type AiDraftPromptFormValues,
  type CreateIssueApiFormValues,
} from "@/lib/schemas";
import type {
  AnalyzedIssueDraftDto,
  AITelemetryDto,
  FindDuplicatesResponseDto,
  ProjectDto,
} from "@/lib/types";
import { useAuth } from "@/providers/app-providers";
import { DUPLICATE_THRESHOLD_OPTIONS, DuplicateMatchesPanel } from "./duplicate-matches-panel";

function formatDraftDescription(draft: AnalyzedIssueDraftDto): string {
  const parts: string[] = [draft.description.trim()];

  if (draft.reproductionSteps.length > 0) {
    const numbered = draft.reproductionSteps.map((step, idx) => `${idx + 1}. ${step}`).join("\n");
    parts.push(`Reproduction Steps:\n${numbered}`);
  }
  if (draft.expectedBehavior.trim().length > 0) {
    parts.push(`Expected Behavior:\n${draft.expectedBehavior.trim()}`);
  }
  if (draft.actualBehavior.trim().length > 0) {
    parts.push(`Actual Behavior:\n${draft.actualBehavior.trim()}`);
  }

  return parts.join("\n\n");
}

export function AiIssueAssistantModal({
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

  const [step, setStep] = useState<"prompt" | "review">("prompt");
  const [aiDraft, setAiDraft] = useState<AnalyzedIssueDraftDto | null>(null);
  const [telemetry, setTelemetry] = useState<AITelemetryDto | null>(null);
  const [dupResult, setDupResult] = useState<FindDuplicatesResponseDto | null>(null);
  const [dupThreshold, setDupThreshold] = useState<number>(0.72);

  const membersQuery = useQuery({
    queryKey: ["workspace-members", workspaceId],
    queryFn: () => listWorkspaceMembers(workspaceId),
    enabled: open && workspaceId.length > 0,
  });

  const promptForm = useForm<AiDraftPromptFormValues>({
    resolver: zodResolver(aiDraftPromptSchema),
    defaultValues: {
      projectId: projects[0]?.id ?? "",
      description: "",
      additionalContext: "",
    },
  });

  const reviewForm = useForm<CreateIssueApiFormValues>({
    resolver: zodResolver(createIssueApiSchema),
    defaultValues: {
      projectId: projects[0]?.id ?? "",
      title: "",
      description: "",
      type: "BUG",
      status: "TODO",
      priority: "MEDIUM",
      severity: "MEDIUM",
      aiCategory: "BACKEND",
      assigneeId: "",
      dueDate: "",
      labelsText: "",
    },
  });

  const generateMutation = useMutation({
    mutationFn: (values: AiDraftPromptFormValues) =>
      generateIssueDraft(workspaceId, {
        ...(values.projectId && values.projectId.length > 0 ? { projectId: values.projectId } : {}),
        description: values.description,
        ...(values.additionalContext && values.additionalContext.length > 0
          ? { additionalContext: values.additionalContext }
          : {}),
      }),
    onSuccess: (result) => {
      setAiDraft(result.draft);
      setTelemetry(result.telemetry);
      const chosenProject = promptForm.getValues("projectId") || projects[0]?.id || "";
      reviewForm.reset({
        projectId: chosenProject,
        title: result.draft.title,
        description: formatDraftDescription(result.draft),
        type: result.draft.type,
        status: "TODO",
        priority: result.draft.priority,
        severity: result.draft.severity,
        aiCategory: result.draft.category as IssueCategory,
        assigneeId: "",
        dueDate: "",
        labelsText: result.draft.category.toLowerCase(),
      });
      setStep("review");
    },
  });

  const saveMutation = useMutation({
    mutationFn: (values: CreateIssueApiFormValues) => createIssue(workspaceId, values),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["issues", workspaceId] }),
        queryClient.invalidateQueries({ queryKey: ["projects", workspaceId] }),
        queryClient.invalidateQueries({ queryKey: ["workspace-labels", workspaceId] }),
      ]);
      onClose();
    },
  });

  const duplicateCheckMutation = useMutation({
    mutationFn: () =>
      findDuplicateIssues(workspaceId, {
        title: reviewForm.getValues("title").trim(),
        description: reviewForm.getValues("description").trim(),
        threshold: dupThreshold,
        limit: 5,
      }),
    onSuccess: (res) => setDupResult(res),
  });

  useEffect(() => {
    if (open) {
      setStep("prompt");
      setAiDraft(null);
      setTelemetry(null);
      setDupResult(null);
      generateMutation.reset();
      saveMutation.reset();
      duplicateCheckMutation.reset();
      promptForm.reset({
        projectId: projects[0]?.id ?? "",
        description: "",
        additionalContext: "",
      });
    }
  }, [open]);

  const memberOptions = canAssignOthers
    ? (membersQuery.data ?? [])
    : (membersQuery.data ?? []).filter((m) => m.userId === user?.id);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={step === "prompt" ? "AI Issue Assistant" : "Review Structured Draft"}
      description={
        step === "prompt"
          ? "Paste an unstructured bug report or request. DevTrack generates a structured draft for your review before saving."
          : "Edit any field below. Nothing is saved to PostgreSQL until you approve."
      }
      footer={
        step === "prompt" ? (
          <>
            <Button variant="ghost" onClick={onClose} disabled={generateMutation.isPending}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="ai-prompt-form"
              variant="primary"
              leftIcon={<Sparkles className="h-3.5 w-3.5" />}
              loading={generateMutation.isPending}
              disabled={projects.length === 0}
            >
              {generateMutation.isPending ? "Analyzing report..." : "Generate Draft"}
            </Button>
          </>
        ) : (
          <>
            <Button
              variant="ghost"
              leftIcon={<ArrowLeft className="h-3.5 w-3.5" />}
              onClick={() => setStep("prompt")}
              disabled={saveMutation.isPending}
            >
              Back to Prompt
            </Button>
            <Button
              type="submit"
              form="ai-review-save-form"
              variant="primary"
              leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
              loading={saveMutation.isPending}
              disabled={projects.length === 0}
            >
              Approve &amp; Save Issue
            </Button>
          </>
        )
      }
    >
      {projects.length === 0 ? (
        <div className="space-y-3 rounded-inner border border-border-subtle bg-elevated p-4 text-xs text-txt-secondary">
          <p>Create a project in this workspace before generating and saving issues.</p>
          <Link
            href="/projects"
            onClick={onClose}
            className="inline-block font-medium text-accent-hover hover:underline"
          >
            Go to Projects &rarr;
          </Link>
        </div>
      ) : step === "prompt" ? (
        <form
          id="ai-prompt-form"
          onSubmit={promptForm.handleSubmit((values) => generateMutation.mutate(values))}
          className="space-y-4"
        >
          {generateMutation.isError ? (
            <div className="rounded-xl border border-danger-border bg-danger-bg px-3 py-2.5 text-xs text-danger">
              {getApiErrorMessage(generateMutation.error)}
            </div>
          ) : null}

          <div className="space-y-1.5">
            <label htmlFor="ai-project" className="block text-xs font-medium text-txt-secondary">
              Target Project
            </label>
            <select
              id="ai-project"
              className="h-9 w-full rounded-xl border border-border-subtle bg-sidebar px-3 text-xs text-txt-primary focus:border-border-focus focus:outline-none"
              {...promptForm.register("projectId")}
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.key} — {p.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="ai-raw-report" className="block text-xs font-medium text-txt-secondary">
              Unstructured Bug Report / Notes
            </label>
            <textarea
              id="ai-raw-report"
              rows={5}
              placeholder="e.g. Customers on Safari report the app crashes when uploading profile pictures above 5MB, works fine for small files..."
              className="w-full rounded-xl border border-border-subtle bg-sidebar p-3 text-xs text-txt-primary placeholder:text-txt-muted focus:border-border-focus focus:outline-none"
              {...promptForm.register("description")}
            />
            {promptForm.formState.errors.description?.message ? (
              <p className="text-[11px] text-danger">
                {promptForm.formState.errors.description.message}
              </p>
            ) : null}
          </div>

          <Input
            label="Additional Environment Context (optional)"
            placeholder="e.g. Next.js 15, Express multer 10MB limit, production ingress"
            {...promptForm.register("additionalContext")}
          />
        </form>
      ) : (
        <form
          id="ai-review-save-form"
          onSubmit={reviewForm.handleSubmit((values) => saveMutation.mutate(values))}
          className="space-y-4"
        >
          {saveMutation.isError ? (
            <div className="rounded-xl border border-danger-border bg-danger-bg px-3 py-2 text-xs text-danger">
              {getApiErrorMessage(saveMutation.error)}
            </div>
          ) : null}

          {aiDraft ? (
            <AiCallout icon={Sparkles} lead="Human review required:">
              <span>
                {aiDraft.reasoning || "Review generated fields and confirm before saving."}
              </span>
              {telemetry ? (
                <span className="mt-1.5 flex flex-wrap items-center gap-2 font-mono text-[10px] text-txt-muted">
                  <Badge tone="accent" className="text-[10px]">
                    {Math.round(aiDraft.confidence * 100)}% confidence
                  </Badge>
                  <span>
                    {telemetry.provider}/{telemetry.model}
                  </span>
                  <span>{telemetry.processingTimeMs}ms</span>
                  {telemetry.totalTokens !== null ? (
                    <span>{telemetry.totalTokens} tokens</span>
                  ) : null}
                </span>
              ) : null}
            </AiCallout>
          ) : null}

          <Input
            label="Title"
            {...reviewForm.register("title")}
            {...(reviewForm.formState.errors.title?.message
              ? { error: reviewForm.formState.errors.title.message }
              : {})}
          />

          <div className="space-y-1.5">
            <label
              htmlFor="ai-review-desc"
              className="block text-xs font-medium text-txt-secondary"
            >
              Structured Description (Summary, Repro Steps, Expected &amp; Actual)
            </label>
            <textarea
              id="ai-review-desc"
              rows={7}
              className="w-full rounded-xl border border-border-subtle bg-sidebar p-3 text-xs leading-relaxed text-txt-primary focus:border-border-focus focus:outline-none"
              {...reviewForm.register("description")}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <label htmlFor="ai-rev-project" className="block text-xs text-txt-secondary">
                Project
              </label>
              <select
                id="ai-rev-project"
                className="h-9 w-full rounded-xl border border-border-subtle bg-sidebar px-2.5 text-xs text-txt-primary focus:border-border-focus focus:outline-none"
                {...reviewForm.register("projectId")}
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.key} — {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label htmlFor="ai-rev-type" className="block text-xs text-txt-secondary">
                Type
              </label>
              <select
                id="ai-rev-type"
                className="h-9 w-full rounded-xl border border-border-subtle bg-sidebar px-2.5 text-xs text-txt-primary focus:border-border-focus focus:outline-none"
                {...reviewForm.register("type")}
              >
                {ISSUE_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label htmlFor="ai-rev-category" className="block text-xs text-txt-secondary">
                AI Category
              </label>
              <select
                id="ai-rev-category"
                className="h-9 w-full rounded-xl border border-border-subtle bg-sidebar px-2.5 text-xs text-txt-primary focus:border-border-focus focus:outline-none"
                {...reviewForm.register("aiCategory")}
              >
                {ISSUE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <label htmlFor="ai-rev-status" className="block text-xs text-txt-secondary">
                Status
              </label>
              <select
                id="ai-rev-status"
                className="h-9 w-full rounded-xl border border-border-subtle bg-sidebar px-2.5 text-xs text-txt-primary focus:border-border-focus focus:outline-none"
                {...reviewForm.register("status")}
              >
                {ISSUE_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label htmlFor="ai-rev-priority" className="block text-xs text-txt-secondary">
                Priority
              </label>
              <select
                id="ai-rev-priority"
                className="h-9 w-full rounded-xl border border-border-subtle bg-sidebar px-2.5 text-xs text-txt-primary focus:border-border-focus focus:outline-none"
                {...reviewForm.register("priority")}
              >
                {ISSUE_PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label htmlFor="ai-rev-severity" className="block text-xs text-txt-secondary">
                Severity
              </label>
              <select
                id="ai-rev-severity"
                className="h-9 w-full rounded-xl border border-border-subtle bg-sidebar px-2.5 text-xs text-txt-primary focus:border-border-focus focus:outline-none"
                {...reviewForm.register("severity")}
              >
                {ISSUE_SEVERITIES.map((sev) => (
                  <option key={sev} value={sev}>
                    {sev}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label htmlFor="ai-rev-assignee" className="block text-xs text-txt-secondary">
                Assignee
              </label>
              <select
                id="ai-rev-assignee"
                className="h-9 w-full rounded-xl border border-border-subtle bg-sidebar px-2.5 text-xs text-txt-primary focus:border-border-focus focus:outline-none"
                {...reviewForm.register("assigneeId")}
              >
                <option value="">Unassigned</option>
                {memberOptions.map((m) => (
                  <option key={m.userId} value={m.userId}>
                    {m.user.name} ({m.role})
                  </option>
                ))}
              </select>
            </div>

            <Input label="Labels (comma-separated)" {...reviewForm.register("labelsText")} />
          </div>

          <div className="space-y-2 rounded-xl border border-border-subtle bg-sidebar/70 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-txt-secondary">
                Semantic Duplicate Check
              </span>
              <div className="flex items-center gap-2">
                <select
                  aria-label="Draft duplicate similarity threshold"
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
