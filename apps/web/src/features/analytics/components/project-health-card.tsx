import { AlertTriangle, CheckCircle2, FolderKanban, ShieldAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import type { AnalyticsProjectHealthDto } from "@/lib/types";

const HEALTH_STYLE: Record<
  AnalyticsProjectHealthDto["healthStatus"],
  {
    tone: "success" | "warning" | "danger" | "accent";
    label: string;
    barClass: string;
    icon: typeof CheckCircle2;
  }
> = {
  HEALTHY: {
    tone: "success",
    label: "Healthy",
    barClass: "bg-status-done",
    icon: CheckCircle2,
  },
  AT_RISK: {
    tone: "warning",
    label: "At Risk",
    barClass: "bg-status-review",
    icon: AlertTriangle,
  },
  CRITICAL: {
    tone: "danger",
    label: "Critical",
    barClass: "bg-status-urgent",
    icon: ShieldAlert,
  },
  COMPLETED: {
    tone: "accent",
    label: "Completed",
    barClass: "bg-accent-primary",
    icon: CheckCircle2,
  },
};

const DEADLINE_LABEL: Record<AnalyticsProjectHealthDto["deadlineProximity"], string> = {
  COMPLETED: "Completed",
  PAST_DUE: "Past due",
  DUE_SOON: "Due soon",
  ON_SCHEDULE: "On schedule",
  NO_DEADLINE: "No deadline",
};

export function ProjectHealthCard({
  projects,
}: {
  projects: readonly AnalyticsProjectHealthDto[];
}) {
  return (
    <Card className="flex h-full flex-col">
      <CardHeader className="pb-2">
        <div className="space-y-0.5">
          <CardTitle>Project Health Matrix</CardTitle>
          <CardDescription>
            Composite health from overdue items, remaining scope, blocked/urgent load, completion %,
            and deadline proximity
          </CardDescription>
        </div>
      </CardHeader>

      <CardContent className="flex-1 pt-2">
        {projects.length === 0 ? (
          <EmptyState
            icon={FolderKanban}
            title="No active projects"
            description="Create a project to monitor delivery health and risk factors."
          />
        ) : (
          <div className="space-y-3">
            {projects.map((proj) => {
              const meta = HEALTH_STYLE[proj.healthStatus];
              const Icon = meta.icon;

              return (
                <div
                  key={proj.id}
                  className="rounded-xl border border-border-subtle bg-sidebar/60 p-3.5 transition-colors hover:border-border-strong"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] text-txt-muted">{proj.key}</span>
                      <span className="text-sm font-medium text-txt-primary">{proj.name}</span>
                    </div>

                    <div className="flex items-center gap-2">
                      <Badge tone={meta.tone}>
                        <Icon className="mr-1 h-3 w-3" />
                        {meta.label} · {proj.healthScore}/100
                      </Badge>
                    </div>
                  </div>

                  <div className="mt-2.5 flex items-center gap-3">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-mutedbg">
                      <div
                        className={`h-full rounded-full ${meta.barClass}`}
                        style={{ width: `${proj.healthScore}%` }}
                      />
                    </div>
                    <span className="font-mono text-[11px] text-txt-secondary tabular-nums">
                      {proj.completionRate}% done ({proj.completedIssues}/{proj.totalIssues})
                    </span>
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-txt-muted">
                    <span>Open: {proj.openIssues}</span>
                    <span className={proj.overdueIssues > 0 ? "text-status-urgent" : ""}>
                      Overdue: {proj.overdueIssues}
                    </span>
                    <span className={proj.blockedOrCriticalIssues > 0 ? "text-amber-300" : ""}>
                      Blocked/Urgent: {proj.blockedOrCriticalIssues}
                    </span>
                    <span>
                      Deadline: {DEADLINE_LABEL[proj.deadlineProximity]}
                      {proj.daysToDeadline !== null
                        ? ` (${proj.daysToDeadline >= 0 ? `${proj.daysToDeadline}d left` : `${Math.abs(proj.daysToDeadline)}d late`})`
                        : ""}
                    </span>
                  </div>

                  {proj.riskDrivers.length > 0 ? (
                    <p className="mt-1.5 text-[11px] text-txt-secondary">
                      {proj.riskDrivers.join(" · ")}
                    </p>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
