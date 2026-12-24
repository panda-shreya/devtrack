"use client";

import type { IssuePriority } from "@devtrack/shared";
import { useMutation } from "@tanstack/react-query";
import { Check, Loader2, Sparkles, ShieldAlert } from "lucide-react";
import { useState } from "react";
import { Badge, PriorityBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { prioritizeWorkspaceIssues } from "@/lib/api/ai.api";
import { getApiErrorMessage } from "@/lib/api-client";
import type { PrioritizeIssuesResponseDto } from "@/lib/types";

export function IssuePrioritizationCard({
  workspaceId,
  issueId,
  currentPriority,
  canEditIssue,
  isApplyingPriority,
  onApplyRecommendedPriority,
}: {
  workspaceId: string;
  issueId: string;
  currentPriority: IssuePriority;
  canEditIssue: boolean;
  isApplyingPriority: boolean;
  onApplyRecommendedPriority: (priority: IssuePriority) => void;
}) {
  const [affectedUsers, setAffectedUsers] = useState("");
  const [dependencyInput, setDependencyInput] = useState("");
  const [result, setResult] = useState<PrioritizeIssuesResponseDto | null>(null);

  const mutation = useMutation({
    mutationFn: () => {
      const parsedUsers = affectedUsers.trim().length > 0 ? Number(affectedUsers) : undefined;
      const deps = dependencyInput
        .split(",")
        .map((s) => s.trim().toUpperCase())
        .filter((s) => s.length >= 2);
      return prioritizeWorkspaceIssues(workspaceId, {
        issueId,
        ...(parsedUsers !== undefined && !Number.isNaN(parsedUsers) && parsedUsers >= 0
          ? { affectedUsersCount: Math.floor(parsedUsers) }
          : {}),
        ...(deps.length > 0 ? { dependencyKeys: deps } : {}),
      });
    },
    onSuccess: (data) => {
      setResult(data);
    },
  });

  const rec = result?.recommendations[0] ?? null;

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="space-y-0.5">
          <CardTitle className="flex items-center gap-1.5 text-xs font-medium">
            <Sparkles className="h-3.5 w-3.5 text-accent-hover" />
            AI Prioritisation Advisor
          </CardTitle>
          <CardDescription className="text-[11px]">
            Evaluates severity, deadline, blockers, dependencies, project importance &amp; impact
          </CardDescription>
        </div>
      </CardHeader>

      <CardContent className="space-y-3 text-xs">
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <label htmlFor="ai-prio-users" className="block text-[11px] text-txt-muted">
              Affected users (opt.)
            </label>
            <input
              id="ai-prio-users"
              type="number"
              min={0}
              value={affectedUsers}
              onChange={(e) => setAffectedUsers(e.target.value)}
              placeholder="e.g. 250"
              className="h-8 w-full rounded-xl border border-border-subtle bg-sidebar px-2.5 text-xs text-txt-primary placeholder:text-txt-muted focus:border-border-focus focus:outline-none"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="ai-prio-deps" className="block text-[11px] text-txt-muted">
              Blocks / Deps (opt.)
            </label>
            <input
              id="ai-prio-deps"
              type="text"
              value={dependencyInput}
              onChange={(e) => setDependencyInput(e.target.value)}
              placeholder="CORE-2, CORE-5"
              className="h-8 w-full rounded-xl border border-border-subtle bg-sidebar px-2.5 text-xs text-txt-primary placeholder:text-txt-muted focus:border-border-focus focus:outline-none"
            />
          </div>
        </div>

        <Button
          size="sm"
          variant="secondary"
          className="w-full"
          disabled={mutation.isPending || !workspaceId}
          onClick={() => mutation.mutate()}
          leftIcon={
            mutation.isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )
          }
        >
          {rec ? "Re-run Priority Analysis" : "Recommend Priority"}
        </Button>

        {mutation.isError ? (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-[11px] text-red-200">
            {getApiErrorMessage(mutation.error)}
          </div>
        ) : null}

        {rec ? (
          <div className="space-y-2.5 rounded-xl border border-border-subtle bg-sidebar/70 p-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] text-txt-muted">Recommended:</span>
                <PriorityBadge priority={rec.recommendedPriority} />
              </div>
              <Badge tone="neutral" className="font-mono text-[10px]">
                Score {rec.urgencyScore}/100
              </Badge>
            </div>

            <ul className="space-y-1 text-[11px] text-txt-secondary">
              {rec.reasons.map((reason) => (
                <li key={reason} className="leading-relaxed">
                  • {reason}
                </li>
              ))}
            </ul>

            <div className="rounded-lg border border-border-subtle bg-surface/60 px-2.5 py-2 text-[11px] text-txt-primary">
              <span className="font-medium text-accent-hover">Suggested action: </span>
              {rec.suggestedAction}
            </div>

            {canEditIssue && rec.recommendedPriority !== currentPriority ? (
              <Button
                size="sm"
                variant="primary"
                className="w-full"
                disabled={isApplyingPriority}
                onClick={() => onApplyRecommendedPriority(rec.recommendedPriority)}
                leftIcon={<Check className="h-3.5 w-3.5" />}
              >
                Confirm &amp; Apply {rec.recommendedPriority}
              </Button>
            ) : (
              <p className="flex items-center gap-1 text-[10px] text-txt-muted">
                <ShieldAlert className="h-3 w-3 shrink-0" />
                {rec.recommendedPriority === currentPriority
                  ? "Current issue priority already matches recommendation."
                  : "Requires Manager/Admin confirmation to change priority."}
              </p>
            )}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
