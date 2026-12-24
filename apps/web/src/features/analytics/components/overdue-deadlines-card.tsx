"use client";

import { CalendarClock, ClockAlert } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { SegmentedTabs } from "@/components/ui/segmented-tabs";
import type { AnalyticsOverdueIssueDto, AnalyticsUpcomingDeadlineDto } from "@/lib/types";

const PRIORITY_TONE: Record<string, "danger" | "warning" | "accent" | "neutral"> = {
  URGENT: "danger",
  HIGH: "warning",
  MEDIUM: "accent",
  LOW: "neutral",
};

export function OverdueAndDeadlinesCard({
  overdueIssues,
  upcomingDeadlines,
}: {
  overdueIssues: readonly AnalyticsOverdueIssueDto[];
  upcomingDeadlines: readonly AnalyticsUpcomingDeadlineDto[];
}) {
  const [tab, setTab] = useState<"overdue" | "upcoming">("overdue");

  return (
    <Card className="flex h-full flex-col">
      <CardHeader className="items-center pb-2">
        <div className="space-y-0.5">
          <CardTitle>Deadlines & Overdue Queue</CardTitle>
          <CardDescription>
            {overdueIssues.length} overdue · {upcomingDeadlines.length} due within 14d
          </CardDescription>
        </div>

        <SegmentedTabs
          ariaLabel="Deadlines queue view"
          value={tab}
          onChange={setTab}
          items={[
            { value: "overdue", label: `Overdue (${overdueIssues.length})` },
            { value: "upcoming", label: `Upcoming (${upcomingDeadlines.length})` },
          ]}
        />
      </CardHeader>

      <CardContent className="flex-1 pt-2">
        {tab === "overdue" ? (
          overdueIssues.length === 0 ? (
            <EmptyState
              icon={ClockAlert}
              title="Zero overdue issues"
              description="All active issues with target dates are currently on schedule."
            />
          ) : (
            <div className="space-y-2">
              {overdueIssues.slice(0, 8).map((issue) => (
                <Link
                  key={issue.id}
                  href={`/issues/${issue.id}`}
                  className="flex items-center justify-between gap-3 rounded-xl border border-border-subtle bg-sidebar/60 px-3.5 py-2.5 transition-colors hover:border-border-strong hover:bg-elevated/60"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] text-txt-muted">{issue.key}</span>
                      <span className="truncate text-xs font-medium text-txt-primary">
                        {issue.title}
                      </span>
                    </div>
                    <p className="text-[11px] text-txt-muted">
                      {issue.projectKey} · {issue.assigneeName ?? "Unassigned"} ·{" "}
                      {issue.status.replaceAll("_", " ")}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <Badge tone={PRIORITY_TONE[issue.priority] ?? "neutral"}>
                      {issue.priority}
                    </Badge>
                    <Badge tone="danger">{issue.daysOverdue}d late</Badge>
                  </div>
                </Link>
              ))}
            </div>
          )
        ) : upcomingDeadlines.length === 0 ? (
          <EmptyState
            icon={CalendarClock}
            title="No upcoming deadlines"
            description="No unresolved issues are scheduled within the next 14 days."
          />
        ) : (
          <div className="space-y-2">
            {upcomingDeadlines.slice(0, 8).map((item) => (
              <Link
                key={item.id}
                href={`/issues/${item.id}`}
                className="flex items-center justify-between gap-3 rounded-xl border border-border-subtle bg-sidebar/60 px-3.5 py-2.5 transition-colors hover:border-border-strong hover:bg-elevated/60"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[11px] text-txt-muted">{item.key}</span>
                    <span className="truncate text-xs font-medium text-txt-primary">
                      {item.title}
                    </span>
                  </div>
                  <p className="text-[11px] text-txt-muted">
                    {item.projectKey} · {item.assigneeName ?? "Unassigned"}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <Badge tone={PRIORITY_TONE[item.priority] ?? "neutral"}>{item.priority}</Badge>
                  <Badge tone={item.daysRemaining <= 2 ? "warning" : "neutral"}>
                    {item.daysRemaining === 0 ? "Due today" : `In ${item.daysRemaining}d`}
                  </Badge>
                </div>
              </Link>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
