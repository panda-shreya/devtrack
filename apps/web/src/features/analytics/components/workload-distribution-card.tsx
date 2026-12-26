"use client";

import { AlertTriangle, CheckCircle2, Users } from "lucide-react";
import { useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import type { AnalyticsDeveloperWorkloadDto } from "@/lib/types";

const LOAD_BADGE: Record<
  AnalyticsDeveloperWorkloadDto["loadStatus"],
  { tone: "danger" | "warning" | "success"; label: string }
> = {
  OVERLOADED: { tone: "danger", label: "Overloaded" },
  ELEVATED: { tone: "warning", label: "Elevated" },
  BALANCED: { tone: "success", label: "Balanced" },
};

export function WorkloadDistributionCard({
  developers,
  averageOpenPerDeveloper,
  imbalanceDetected,
  imbalanceSummary,
}: {
  developers: readonly AnalyticsDeveloperWorkloadDto[];
  averageOpenPerDeveloper: number;
  imbalanceDetected: boolean;
  imbalanceSummary: string;
}) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const chartData = developers.slice(0, 8).map((dev) => ({
    name: dev.assigneeName,
    backlogTodo: dev.backlogIssues + dev.todoIssues,
    inProgress: dev.inProgressIssues,
    inReview: dev.inReviewIssues,
    completed: dev.completedIssues,
  }));

  return (
    <Card className="flex h-full flex-col">
      <CardHeader className="pb-2">
        <div className="space-y-0.5">
          <CardTitle>Developer Workload Distribution</CardTitle>
          <CardDescription>
            Open issue allocation across assignees (avg {averageOpenPerDeveloper} open / engineer)
          </CardDescription>
        </div>

        <Badge tone={imbalanceDetected ? "warning" : "success"}>
          {imbalanceDetected ? "Imbalance detected" : "Balanced"}
        </Badge>
      </CardHeader>

      <CardContent className="flex flex-1 flex-col gap-4 pt-2">
        <div
          className={`flex items-start gap-2.5 rounded-xl border px-3 py-2 text-xs ${
            imbalanceDetected
              ? "border-amber-500/30 bg-amber-500/10 text-amber-200"
              : "border-emerald-500/25 bg-emerald-500/10 text-emerald-200"
          }`}
        >
          {imbalanceDetected ? (
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
          ) : (
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
          )}
          <span>{imbalanceSummary}</span>
        </div>

        {developers.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No developer workload recorded"
            description="Assign issues to workspace members to measure capacity and balance."
          />
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-txt-secondary">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#52525b]" />
                Backlog / Todo
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[var(--status-progress)]" />
                In Progress
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[var(--status-review)]" />
                In Review
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[var(--status-done)]" />
                Completed
              </span>
            </div>

            <div className="h-52 w-full">
              {!mounted ? (
                <Skeleton className="h-full w-full" />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={chartData}
                    layout="vertical"
                    barSize={14}
                    margin={{ top: 2, right: 12, left: 4, bottom: 0 }}
                  >
                    <CartesianGrid
                      stroke="var(--border-subtle)"
                      strokeDasharray="2 4"
                      horizontal={false}
                    />
                    <XAxis
                      type="number"
                      allowDecimals={false}
                      tick={{ fill: "var(--text-muted)", fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={92}
                      tick={{ fill: "var(--text-secondary)", fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      cursor={{ fill: "var(--bg-elevated)", opacity: 0.45 }}
                      contentStyle={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-strong)",
                        borderRadius: "12px",
                        fontSize: "12px",
                        color: "var(--text-primary)",
                      }}
                    />
                    <Bar
                      dataKey="backlogTodo"
                      name="Backlog / Todo"
                      stackId="load"
                      fill="#52525b"
                      isAnimationActive={false}
                    />
                    <Bar
                      dataKey="inProgress"
                      name="In Progress"
                      stackId="load"
                      fill="var(--status-progress)"
                      isAnimationActive={false}
                    />
                    <Bar
                      dataKey="inReview"
                      name="In Review"
                      stackId="load"
                      fill="var(--status-review)"
                      isAnimationActive={false}
                    />
                    <Bar
                      dataKey="completed"
                      name="Completed"
                      stackId="load"
                      fill="var(--status-done)"
                      radius={[0, 6, 6, 0]}
                      isAnimationActive={false}
                    />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>

            <div className="space-y-1.5 border-t border-border-subtle pt-3">
              {developers.slice(0, 6).map((dev) => {
                const badge = LOAD_BADGE[dev.loadStatus];
                return (
                  <div
                    key={dev.assigneeId ?? "unassigned"}
                    className="flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="truncate font-medium text-txt-primary">
                        {dev.assigneeName}
                      </span>
                      {dev.assigneeId !== null ? (
                        <Badge tone={badge.tone}>{badge.label}</Badge>
                      ) : (
                        <Badge tone="neutral">Unassigned</Badge>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-3 font-mono text-[11px] text-txt-secondary tabular-nums">
                      <span>{dev.openIssues} open</span>
                      {dev.overdueIssues > 0 ? (
                        <span className="text-status-urgent">{dev.overdueIssues} late</span>
                      ) : null}
                      <span>{dev.loadSharePct}%</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
