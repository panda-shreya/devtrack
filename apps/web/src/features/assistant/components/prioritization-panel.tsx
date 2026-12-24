"use client";

import type { IssuePriority } from "@devtrack/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Check, ExternalLink, Loader2, ShieldAlert, Sparkles } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Badge, PriorityBadge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { prioritizeWorkspaceIssues } from "@/lib/api/ai.api";
import { updateIssue } from "@/lib/api/issues.api";
import { getApiErrorMessage } from "@/lib/api-client";
import type { PrioritizeIssuesResponseDto, ProjectDto } from "@/lib/types";

export function PrioritizationPanel({
  workspaceId,
  projects,
}: {
  workspaceId: string;
  projects: readonly ProjectDto[];
}) {
  const queryClient = useQueryClient();
  const [selectedProjectId, setSelectedProjectId] = useState("");
  const [result, setResult] = useState<PrioritizeIssuesResponseDto | null>(null);
  const [appliedIds, setAppliedIds] = useState<Record<string, IssuePriority>>({});

  const prioritizeMutation = useMutation({
    mutationFn: () =>
      prioritizeWorkspaceIssues(workspaceId, {
        ...(selectedProjectId ? { projectId: selectedProjectId } : {}),
        limit: 12,
        mode: "auto",
      }),
    onSuccess: (data) => {
      setResult(data);
      setAppliedIds({});
    },
  });

  const applyPriorityMutation = useMutation({
    mutationFn: ({ issueId, priority }: { issueId: string; priority: IssuePriority }) =>
      updateIssue(workspaceId, issueId, { priority }),
    onSuccess: async (_updated, variables) => {
      setAppliedIds((prev) => ({ ...prev, [variables.issueId]: variables.priority }));
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["issues", workspaceId] }),
        queryClient.invalidateQueries({ queryKey: ["analytics", workspaceId] }),
      ]);
    },
  });

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="items-center pb-3">
          <div className="space-y-0.5">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Sparkles className="h-4 w-4 text-accent-hover" />
              AI Task Prioritisation Queue
            </CardTitle>
            <CardDescription className="text-xs">
              Ranks open issues using severity, deadlines, dependencies, blocked state, project
              importance, and team workload. Never silently modifies your data.
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter prioritization scope by project"
              value={selectedProjectId}
              onChange={(e) => setSelectedProjectId(e.target.value)}
              className="h-9 rounded-xl border border-border-subtle bg-sidebar px-3 text-xs text-txt-primary focus:border-accent-primary focus:outline-none"
            >
              <option value="">All workspace projects</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.key} — {p.name}
                </option>
              ))}
            </select>

            <Button
              variant="primary"
              size="sm"
              disabled={prioritizeMutation.isPending || !workspaceId}
              onClick={() => prioritizeMutation.mutate()}
              leftIcon={
                prioritizeMutation.isPending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )
              }
            >
              {result ? "Re-rank Open Issues" : "Prioritise Open Issues"}
            </Button>
          </div>
        </CardHeader>

        {prioritizeMutation.isError ? (
          <CardContent className="pt-0">
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-200">
              {getApiErrorMessage(prioritizeMutation.error)}
            </div>
          </CardContent>
        ) : null}
      </Card>

      {!result ? (
        <EmptyState
          icon={Sparkles}
          title="Ready to prioritise your open backlog"
          description="Select a project scope or run workspace-wide prioritisation to review urgency scores, blocking impact, and suggested assignees."
        />
      ) : result.recommendations.length === 0 ? (
        <EmptyState
          icon={Check}
          title="No open issues to prioritise"
          description={result.advisoryNote}
        />
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-txt-muted">
            <div className="flex items-center gap-2">
              <Badge tone="accent">{result.scopeLabel}</Badge>
              <Badge tone="neutral">{result.method.toUpperCase()}</Badge>
              <span>Scanned {result.scannedOpenCount} open issue(s)</span>
            </div>
            <span className="flex items-center gap-1">
              <ShieldAlert className="h-3 w-3 text-amber-400" />
              {result.advisoryNote}
            </span>
          </div>

          {result.recommendations.map((rec, index) => {
            const appliedPriority = appliedIds[rec.issueId];
            const effectiveCurrent = appliedPriority ?? rec.currentPriority;
            const needsConfirm = effectiveCurrent !== rec.recommendedPriority;

            return (
              <Card key={rec.issueId} className="p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[11px] font-semibold text-accent-hover">
                        #{index + 1}
                      </span>
                      <Link
                        href={`/issues/${rec.issueId}`}
                        className="inline-flex items-center gap-1 font-mono text-xs text-txt-muted hover:text-txt-primary"
                      >
                        {rec.key}
                        <ExternalLink className="h-3 w-3" />
                      </Link>
                      <span className="text-sm font-medium text-txt-primary">{rec.title}</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-txt-muted">
                      <StatusBadge status={rec.status} />
                      <span>Severity: {rec.severity}</span>
                      <span>Owner: {rec.assigneeName ?? "Unassigned"}</span>
                      {rec.dueDate ? <span>Due: {rec.dueDate}</span> : null}
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <Badge tone="neutral" className="font-mono text-[11px]">
                      Score {rec.urgencyScore}/100
                    </Badge>
                    <PriorityBadge priority={effectiveCurrent} />
                    {needsConfirm ? (
                      <>
                        <ArrowRight className="h-3.5 w-3.5 text-txt-muted" />
                        <PriorityBadge priority={rec.recommendedPriority} />
                      </>
                    ) : null}
                  </div>
                </div>

                <ul className="mt-3 space-y-1 text-xs text-txt-secondary">
                  {rec.reasons.map((reason) => (
                    <li key={reason} className="leading-relaxed">
                      • {reason}
                    </li>
                  ))}
                </ul>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border-subtle bg-sidebar/70 px-3.5 py-2.5">
                  <p className="text-xs text-txt-primary">
                    <span className="font-medium text-accent-hover">Suggested Action: </span>
                    {rec.suggestedAction}
                  </p>

                  {needsConfirm ? (
                    <Button
                      size="sm"
                      variant="primary"
                      disabled={applyPriorityMutation.isPending}
                      onClick={() =>
                        applyPriorityMutation.mutate({
                          issueId: rec.issueId,
                          priority: rec.recommendedPriority,
                        })
                      }
                      leftIcon={<Check className="h-3.5 w-3.5" />}
                    >
                      Confirm &amp; Apply {rec.recommendedPriority}
                    </Button>
                  ) : (
                    <Badge tone="success">
                      <Check className="mr-1 h-3 w-3" />
                      {appliedPriority ? "Applied" : "Aligned"}
                    </Badge>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
