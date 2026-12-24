"use client";

import { useMutation } from "@tanstack/react-query";
import { CheckCircle2, Compass, Loader2, Sparkles } from "lucide-react";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { generateWeeklyAnalyticsSummary } from "@/lib/api/analytics.api";
import { getApiErrorMessage } from "@/lib/api-client";
import type { AnalyticsRange, WeeklyAnalyticsSummaryDto } from "@/lib/types";

export function WeeklySummaryCard({
  workspaceId,
  projectId,
  range,
  scopeLabel,
}: {
  workspaceId: string;
  projectId?: string | undefined;
  range: AnalyticsRange;
  scopeLabel: string;
}) {
  const [summary, setSummary] = useState<WeeklyAnalyticsSummaryDto | null>(null);

  const mutation = useMutation({
    mutationFn: () =>
      generateWeeklyAnalyticsSummary(workspaceId, {
        range,
        ...(projectId ? { projectId } : {}),
        mode: "auto",
      }),
    onSuccess: (data) => {
      setSummary(data);
    },
  });

  return (
    <Card className="flex flex-col">
      <CardHeader className="items-center pb-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-accent-hover" />
            <CardTitle>AI Weekly Delivery Briefing</CardTitle>
          </div>
          <CardDescription>
            Combines PostgreSQL analytics facts for {scopeLabel} with AI-generated risk reasoning
          </CardDescription>
        </div>

        <Button
          variant="primary"
          size="sm"
          leftIcon={
            mutation.isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )
          }
          onClick={() => mutation.mutate()}
          disabled={mutation.isPending || !workspaceId}
        >
          {summary ? "Refresh Weekly Summary" : "Generate Weekly Summary"}
        </Button>
      </CardHeader>

      <CardContent className="space-y-4">
        {mutation.isError ? (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-200">
            {getApiErrorMessage(mutation.error)}
          </div>
        ) : null}

        {!summary ? (
          <div className="rounded-xl border border-border-subtle bg-sidebar/60 px-4 py-4 text-xs text-txt-secondary">
            Click <span className="font-medium text-txt-primary">Generate Weekly Summary</span> to
            synthesize 7-day completion throughput, overdue exposure, project health risks, and
            developer workload balance into an executive summary.
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-txt-muted">
              <Badge tone="accent">{summary.weekKey}</Badge>
              <Badge tone="neutral">{summary.method.toUpperCase()}</Badge>
              <span className="font-mono">{summary.telemetry.model}</span>
              <span>· {Math.round(summary.telemetry.processingTimeMs)}ms</span>
            </div>

            <div className="rounded-xl border border-border-subtle bg-sidebar/70 p-4">
              <p className="text-sm leading-relaxed text-txt-primary">{summary.narrative.answer}</p>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="space-y-2 rounded-xl border border-border-subtle bg-sidebar/40 p-3.5">
                <div className="flex items-center gap-1.5 text-xs font-medium text-txt-primary">
                  <CheckCircle2 className="h-3.5 w-3.5 text-status-done" />
                  <span>Database-Verified Analytics Facts</span>
                </div>
                <ul className="space-y-1.5 text-xs text-txt-secondary">
                  {summary.analyticsHighlights.map((item) => (
                    <li key={item} className="leading-relaxed">
                      • {item}
                    </li>
                  ))}
                  {summary.narrative.verifiedFacts.map((fact) => (
                    <li key={fact} className="leading-relaxed">
                      • {fact}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="space-y-2 rounded-xl border border-border-subtle bg-sidebar/40 p-3.5">
                <div className="flex items-center gap-1.5 text-xs font-medium text-txt-primary">
                  <Compass className="h-3.5 w-3.5 text-accent-hover" />
                  <span>AI Recommendations (Advisory)</span>
                </div>
                <ul className="space-y-1.5 text-xs text-txt-secondary">
                  {summary.narrative.recommendations.map((rec) => (
                    <li key={rec} className="leading-relaxed">
                      • {rec}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
