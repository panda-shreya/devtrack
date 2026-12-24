"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  ExternalLink,
  FolderKanban,
  ListChecks,
  Send,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { useWorkspaceContext } from "@/components/layout/workspace-shell";
import { AiCallout } from "@/components/ui/ai-callout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { SegmentedTabs } from "@/components/ui/segmented-tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { askProjectAssistant } from "@/lib/api/ai.api";
import { listProjects } from "@/lib/api/projects.api";
import { getApiErrorMessage } from "@/lib/api-client";
import { projectAssistantPromptSchema, type ProjectAssistantPromptFormValues } from "@/lib/schemas";
import type { ProjectAssistantResponseDto, ProjectContextSnapshotDto } from "@/lib/types";
import { PrioritizationPanel } from "./prioritization-panel";

const EXAMPLE_QUESTIONS = [
  "Which issues are most urgent?",
  "Why is this project falling behind?",
  "Which tasks are overdue?",
  "What are the major blockers?",
  "Summarize this project's current status.",
  "Which developers have the highest workload?",
  "What should the team prioritize this week?",
] as const;

interface AssistantTurn {
  id: string;
  question: string;
  askedAt: string;
  result: ProjectAssistantResponseDto;
}

export function ProjectAssistantView() {
  const { activeWorkspace } = useWorkspaceContext();
  const workspaceId = activeWorkspace?.id ?? "";
  const [modeTab, setModeTab] = useState<"qa" | "prioritize">("qa");
  const [turns, setTurns] = useState<AssistantTurn[]>([]);
  const [latestSnapshot, setLatestSnapshot] = useState<ProjectContextSnapshotDto | null>(null);

  useEffect(() => {
    setTurns([]);
    setLatestSnapshot(null);
  }, [workspaceId]);

  const projectsQuery = useQuery({
    queryKey: ["projects", workspaceId, "assistant-scope"],
    queryFn: () => listProjects(workspaceId, { limit: 50, includeArchived: false }),
    enabled: workspaceId.length > 0,
  });

  const {
    register,
    handleSubmit,
    setValue,
    resetField,
    formState: { errors },
  } = useForm<ProjectAssistantPromptFormValues>({
    resolver: zodResolver(projectAssistantPromptSchema),
    defaultValues: {
      projectId: "",
      question: "",
    },
  });

  const askMutation = useMutation({
    mutationFn: (values: ProjectAssistantPromptFormValues) =>
      askProjectAssistant(workspaceId, {
        question: values.question,
        ...(values.projectId && values.projectId.length > 0 ? { projectId: values.projectId } : {}),
      }),
    onSuccess: (res, variables) => {
      setTurns((prev) => [
        {
          id: res.telemetry.requestId || `${Date.now()}`,
          question: variables.question,
          askedAt: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          result: res,
        },
        ...prev,
      ]);
      setLatestSnapshot(res.snapshot);
      resetField("question");
    },
  });

  if (!activeWorkspace) {
    return (
      <section className="mx-auto max-w-6xl py-6">
        <EmptyState
          icon={Sparkles}
          title="Select or create a workspace"
          description="Create or join a workspace to query live project status, workload, and delivery risks."
        />
      </section>
    );
  }

  const projects = projectsQuery.data?.items ?? [];

  return (
    <section className="mx-auto max-w-7xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-lg font-medium tracking-tight text-txt-primary">
              AI Project Assistant
            </h1>
            <Badge tone="accent" className="text-[10px]">
              Grounded in PostgreSQL
            </Badge>
          </div>
          <p className="mt-1 text-xs text-txt-secondary">
            Ask engineering delivery questions or run AI prioritisation for{" "}
            <span className="font-medium text-txt-primary">{activeWorkspace.name}</span>. Verified
            database facts are strictly separated from AI recommendations.
          </p>
        </div>

        <SegmentedTabs
          ariaLabel="AI workspace mode"
          value={modeTab}
          onChange={setModeTab}
          items={[
            { value: "qa", label: "Project Q&A", icon: Sparkles },
            { value: "prioritize", label: "Task Prioritisation", icon: ListChecks },
          ]}
        />
      </div>

      {modeTab === "prioritize" ? (
        <PrioritizationPanel workspaceId={workspaceId} projects={projects} />
      ) : (
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Main Conversation & Composer */}
          <div className="space-y-4 lg:col-span-8">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-xs font-medium text-txt-secondary">
                  <Sparkles className="h-3.5 w-3.5 text-accent-hover" />
                  Ask about urgency, overdue tasks, developer workload, or sprint priorities
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <form
                  onSubmit={handleSubmit((values) => askMutation.mutate(values))}
                  className="space-y-3"
                >
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="space-y-1 sm:col-span-1">
                      <label
                        htmlFor="assistant-project-scope"
                        className="flex items-center gap-1.5 text-[11px] font-medium text-txt-secondary"
                      >
                        <FolderKanban className="h-3 w-3 text-txt-muted" />
                        <span>Scope</span>
                      </label>
                      <select
                        id="assistant-project-scope"
                        className="h-9 w-full rounded-xl border border-border-subtle bg-sidebar px-2.5 text-xs text-txt-primary focus:border-border-focus focus:outline-none"
                        {...register("projectId")}
                      >
                        <option value="">All workspace projects</option>
                        {projects.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.key} — {p.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1 sm:col-span-2">
                      <label
                        htmlFor="assistant-question"
                        className="block text-[11px] font-medium text-txt-secondary"
                      >
                        Question
                      </label>
                      <div className="flex gap-2">
                        <input
                          id="assistant-question"
                          type="text"
                          placeholder="e.g. Which developers have the highest workload?"
                          className={`h-9 flex-1 rounded-xl border bg-sidebar px-3 text-xs text-txt-primary placeholder:text-txt-muted focus:border-border-focus focus:outline-none ${
                            errors.question ? "border-danger" : "border-border-subtle"
                          }`}
                          {...register("question")}
                        />
                        <Button
                          type="submit"
                          variant="primary"
                          loading={askMutation.isPending}
                          leftIcon={<Send className="h-3.5 w-3.5" />}
                        >
                          Ask
                        </Button>
                      </div>
                      {errors.question?.message ? (
                        <p className="text-[11px] text-danger">{errors.question.message}</p>
                      ) : null}
                    </div>
                  </div>
                </form>

                <div className="space-y-1.5 border-t border-border-subtle pt-3">
                  <span className="block text-[11px] text-txt-muted">Suggested prompts:</span>
                  <div className="flex flex-wrap gap-1.5">
                    {EXAMPLE_QUESTIONS.map((q) => (
                      <button
                        key={q}
                        type="button"
                        disabled={askMutation.isPending}
                        onClick={() => {
                          setValue("question", q, { shouldDirty: true });
                          askMutation.mutate({
                            question: q,
                            projectId:
                              (
                                document.getElementById(
                                  "assistant-project-scope",
                                ) as HTMLSelectElement | null
                              )?.value ?? "",
                          });
                        }}
                        className="rounded-full border border-border-subtle bg-sidebar px-2.5 py-1 text-[11px] text-txt-secondary transition-colors hover:border-border-strong hover:text-txt-primary disabled:opacity-50"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>

                {askMutation.isError ? (
                  <div
                    role="alert"
                    className="flex items-center gap-2 rounded-xl border border-danger-border bg-danger-bg px-3 py-2.5 text-xs text-danger"
                  >
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    <span>{getApiErrorMessage(askMutation.error)}</span>
                  </div>
                ) : null}
              </CardContent>
            </Card>

            {askMutation.isPending ? (
              <Card>
                <CardContent className="space-y-3 py-5">
                  <Skeleton className="h-4 w-48" />
                  <Skeleton className="h-14 w-full" />
                  <Skeleton className="h-20 w-full" />
                </CardContent>
              </Card>
            ) : null}

            {turns.length === 0 && !askMutation.isPending ? (
              <EmptyState
                icon={Sparkles}
                title="No queries yet"
                description="Click a suggested prompt above or ask your own question. Express fetches real workspace issues and metrics before calling the AI service."
              />
            ) : (
              <div className="space-y-4">
                {turns.map((turn) => {
                  const { response, method, telemetry, snapshot } = turn.result;
                  return (
                    <Card key={turn.id}>
                      <CardHeader className="border-b border-border-subtle pb-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <CardTitle className="text-sm font-medium text-txt-primary">
                            &ldquo;{turn.question}&rdquo;
                          </CardTitle>
                          <div className="flex items-center gap-1.5 text-[10px] text-txt-muted">
                            <Badge tone="neutral" className="font-mono">
                              {snapshot.scopeLabel}
                            </Badge>
                            <Badge tone="accent" className="font-mono">
                              {telemetry.model}
                            </Badge>
                            <Badge tone="neutral" className="font-mono">
                              {method}
                            </Badge>
                            <span className="font-mono">{turn.askedAt}</span>
                          </div>
                        </div>
                      </CardHeader>

                      <CardContent className="space-y-4 pt-4">
                        <div>
                          <p className="text-xs leading-relaxed text-txt-primary">
                            {response.answer}
                          </p>
                        </div>

                        {/* Database-Verified Facts */}
                        <div className="rounded-xl border border-border-subtle bg-sidebar/70 p-3.5">
                          <div className="mb-2 flex items-center gap-1.5 text-[11px] font-medium text-success">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>Verified Facts (from PostgreSQL)</span>
                          </div>
                          <ul className="space-y-1.5 text-xs text-txt-secondary">
                            {response.verifiedFacts.map((fact) => (
                              <li key={fact} className="flex items-start gap-2">
                                <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-txt-muted" />
                                <span>{fact}</span>
                              </li>
                            ))}
                          </ul>

                          {response.referencedIssues.length > 0 ? (
                            <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-border-subtle pt-2.5">
                              <span className="text-[10px] text-txt-muted">Referenced issues:</span>
                              {response.referencedIssues.map((key) => (
                                <Link
                                  key={key}
                                  href={`/issues/${key}`}
                                  className="inline-flex items-center gap-1 rounded-full border border-border-subtle bg-surface px-2 py-0.5 font-mono text-[10px] text-accent-hover hover:border-border-strong hover:underline"
                                >
                                  {key}
                                  <ExternalLink className="h-2.5 w-2.5" />
                                </Link>
                              ))}
                            </div>
                          ) : null}
                        </div>

                        {/* AI Advisory Recommendations */}
                        {response.recommendations.length > 0 ? (
                          <AiCallout icon={Sparkles} lead="AI Recommendations (Advisory)">
                            <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-txt-secondary">
                              {response.recommendations.map((rec) => (
                                <li key={rec}>{rec}</li>
                              ))}
                            </ul>
                          </AiCallout>
                        ) : null}

                        <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-txt-muted">
                          <span>{response.groundingNote}</span>
                          <span className="font-mono">
                            {telemetry.processingTimeMs} ms
                            {telemetry.totalTokens !== null
                              ? ` · ${telemetry.totalTokens} tokens`
                              : ""}
                          </span>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Side Rail: Grounded Metrics & Security Notice */}
          <div className="space-y-4 lg:col-span-4">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-xs font-medium">
                  <Database className="h-3.5 w-3.5 text-accent-hover" />
                  Live Authorized Snapshot
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 text-xs">
                {!latestSnapshot ? (
                  <p className="text-txt-muted">
                    Ask a question to inspect live verified workspace counts, overdue queues, and
                    developer workload alongside the assistant answer.
                  </p>
                ) : (
                  <>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="rounded-xl border border-border-subtle bg-sidebar p-2.5">
                        <span className="block text-[10px] text-txt-muted">Open Issues</span>
                        <span className="mt-0.5 block font-mono text-base font-medium text-txt-primary">
                          {latestSnapshot.openIssues}
                        </span>
                      </div>
                      <div className="rounded-xl border border-border-subtle bg-sidebar p-2.5">
                        <span className="block text-[10px] text-txt-muted">Overdue</span>
                        <span
                          className={`mt-0.5 block font-mono text-base font-medium ${
                            latestSnapshot.overdueIssuesCount > 0 ? "text-danger" : "text-success"
                          }`}
                        >
                          {latestSnapshot.overdueIssuesCount}
                        </span>
                      </div>
                      <div className="rounded-xl border border-border-subtle bg-sidebar p-2.5">
                        <span className="block text-[10px] text-txt-muted">Completed</span>
                        <span className="mt-0.5 block font-mono text-base font-medium text-txt-primary">
                          {latestSnapshot.completedIssues}
                        </span>
                      </div>
                      <div className="rounded-xl border border-border-subtle bg-sidebar p-2.5">
                        <span className="block text-[10px] text-txt-muted">Urgent / Critical</span>
                        <span className="mt-0.5 block font-mono text-base font-medium text-warning">
                          {latestSnapshot.urgentIssues.length}
                        </span>
                      </div>
                    </div>

                    {latestSnapshot.workloadByDeveloper.length > 0 ? (
                      <div className="space-y-2 border-t border-border-subtle pt-3">
                        <span className="flex items-center gap-1.5 text-[11px] font-medium text-txt-secondary">
                          <Users className="h-3.5 w-3.5 text-txt-muted" />
                          Open Workload Distribution
                        </span>
                        <ul className="space-y-1.5">
                          {latestSnapshot.workloadByDeveloper.slice(0, 6).map((dev) => (
                            <li
                              key={dev.developerName}
                              className="flex items-center justify-between text-[11px]"
                            >
                              <span className="truncate text-txt-secondary">
                                {dev.developerName}
                              </span>
                              <span className="font-mono text-txt-primary">
                                {dev.openIssues} open
                                {dev.overdueIssues > 0 ? (
                                  <span className="ml-1 text-danger">
                                    ({dev.overdueIssues} late)
                                  </span>
                                ) : null}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                  </>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-xs font-medium">
                  <ShieldCheck className="h-3.5 w-3.5 text-success" />
                  Tenant Isolation &amp; Grounding
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-[11px] leading-relaxed text-txt-secondary">
                <p>
                  Every question passes through Express RBAC before summarizing up to 100 active
                  issues in your selected workspace or project.
                </p>
                <p>
                  Unknown issue keys hallucinated by an LLM are stripped server-side, and
                  statistical answers never invent metrics outside the verified snapshot.
                </p>
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </section>
  );
}
