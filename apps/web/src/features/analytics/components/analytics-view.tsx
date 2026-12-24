"use client";

import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  CircleDot,
  FolderKanban,
  Gauge,
  RefreshCw,
  Rocket,
} from "lucide-react";
import { useState } from "react";
import { useWorkspaceContext } from "@/components/layout/workspace-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { SegmentedTabs } from "@/components/ui/segmented-tabs";
import { CardSkeleton, Skeleton } from "@/components/ui/skeleton";
import { DoraDashboardView } from "@/features/dora/components/dora-dashboard-view";
import { getWorkspaceAnalytics } from "@/lib/api/analytics.api";
import { listProjects } from "@/lib/api/projects.api";
import { getApiErrorMessage } from "@/lib/api-client";
import type { AnalyticsRange } from "@/lib/types";
import { CompletionTrendsCard } from "./completion-trends-card";
import { OverdueAndDeadlinesCard } from "./overdue-deadlines-card";
import { ProjectHealthCard } from "./project-health-card";
import { WeeklyActivityCard } from "./weekly-activity-card";
import { WeeklySummaryCard } from "./weekly-summary-card";
import { WorkloadDistributionCard } from "./workload-distribution-card";

const RANGE_OPTIONS: Array<{ value: AnalyticsRange; label: string }> = [
  { value: "7d", label: "7D" },
  { value: "14d", label: "14D" },
  { value: "30d", label: "30D" },
  { value: "90d", label: "90D" },
];

export function AnalyticsView() {
  const { activeWorkspace } = useWorkspaceContext();
  const workspaceId = activeWorkspace?.id ?? "";

  const [section, setSection] = useState<"analytics" | "dora">("analytics");
  const [range, setRange] = useState<AnalyticsRange>("30d");
  const [selectedProjectId, setSelectedProjectId] = useState<string>("");

  const projectsQuery = useQuery({
    queryKey: ["projects", workspaceId, "analytics-filter"],
    queryFn: () => listProjects(workspaceId, { page: 1, limit: 100 }),
    enabled: workspaceId.length > 0,
  });

  const analyticsQuery = useQuery({
    queryKey: ["analytics", workspaceId, range, selectedProjectId || "all"],
    queryFn: () =>
      getWorkspaceAnalytics(workspaceId, {
        range,
        ...(selectedProjectId ? { projectId: selectedProjectId } : {}),
      }),
    enabled: workspaceId.length > 0 && section === "analytics",
  });

  const projects = projectsQuery.data?.items ?? [];

  if (section === "dora") {
    return (
      <section className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-[26px] font-medium tracking-tight text-txt-primary">
              DORA Delivery Metrics
            </h1>
            <p className="text-xs text-txt-muted">
              Engineering delivery velocity and stability measured from deployment and recovery
              events.
            </p>
          </div>

          <SegmentedTabs
            ariaLabel="Analytics workspace section"
            value={section}
            onChange={setSection}
            items={[
              { value: "analytics", label: "Project Analytics", icon: BarChart3 },
              { value: "dora", label: "DORA Metrics", icon: Rocket },
            ]}
          />
        </div>

        <DoraDashboardView workspaceId={workspaceId} projects={projects} />
      </section>
    );
  }

  if (analyticsQuery.isLoading) {
    return (
      <section className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <Skeleton className="h-9 w-72" />
          <Skeleton className="h-10 w-64 rounded-full" />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
        </div>
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          <CardSkeleton />
          <CardSkeleton />
        </div>
      </section>
    );
  }

  if (analyticsQuery.error || !analyticsQuery.data) {
    return (
      <EmptyState
        icon={AlertTriangle}
        title="Unable to load workspace analytics"
        description={
          analyticsQuery.error
            ? getApiErrorMessage(analyticsQuery.error)
            : "Select or create a workspace to view project analytics."
        }
        action={
          <Button
            variant="secondary"
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            onClick={() => void analyticsQuery.refetch()}
          >
            Retry
          </Button>
        }
      />
    );
  }

  const report = analyticsQuery.data;

  const healthTone =
    report.kpis.overallHealthStatus === "HEALTHY"
      ? "success"
      : report.kpis.overallHealthStatus === "AT_RISK"
        ? "warning"
        : report.kpis.overallHealthStatus === "CRITICAL"
          ? "danger"
          : "neutral";

  return (
    <section className="space-y-5">
      {/* Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-[26px] font-medium tracking-tight text-txt-primary">
              Intelligent Project Analytics
            </h1>
            <Badge tone="accent">{report.scopeLabel}</Badge>
            <Badge tone={healthTone}>Health {report.kpis.overallHealthScore}/100</Badge>
          </div>
          <p className="text-xs text-txt-muted">
            Real PostgreSQL delivery metrics: overdue exposure, workload balance, completion trends,
            project health, and AI weekly summaries.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <SegmentedTabs
            ariaLabel="Analytics workspace section"
            value={section}
            onChange={setSection}
            items={[
              { value: "analytics", label: "Project Analytics", icon: BarChart3 },
              { value: "dora", label: "DORA Metrics", icon: Rocket },
            ]}
          />

          <select
            aria-label="Filter analytics by project"
            value={selectedProjectId}
            onChange={(event) => setSelectedProjectId(event.target.value)}
            className="h-9 rounded-xl border border-border-subtle bg-surface px-3 text-xs text-txt-primary outline-none focus:border-accent-primary"
          >
            <option value="">All workspace projects</option>
            {projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.key} — {project.name}
              </option>
            ))}
          </select>

          <SegmentedTabs
            ariaLabel="Analytics time window"
            value={range}
            onChange={setRange}
            items={RANGE_OPTIONS}
          />

          <Button
            variant="secondary"
            size="sm"
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            onClick={() => void analyticsQuery.refetch()}
          >
            Refresh
          </Button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Card className="p-4">
          <div className="flex items-center justify-between text-xs text-txt-secondary">
            <span>Total Projects</span>
            <FolderKanban className="h-4 w-4 text-txt-muted" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-normal tabular-nums text-txt-primary">
              {report.kpis.totalProjects}
            </span>
            <span className="text-xs text-txt-muted">{report.kpis.activeProjects} active</span>
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between text-xs text-txt-secondary">
            <span>Open Issues</span>
            <CircleDot className="h-4 w-4 text-txt-muted" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-normal tabular-nums text-txt-primary">
              {report.kpis.openIssues}
            </span>
            <span className="text-xs text-txt-muted">
              {report.kpis.blockedOrCriticalIssues} blocked/urgent
            </span>
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between text-xs text-txt-secondary">
            <span>Completed</span>
            <CheckCircle2 className="h-4 w-4 text-status-done" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-normal tabular-nums text-txt-primary">
              {report.kpis.completedIssues}
            </span>
            <span className="text-xs text-status-done">{report.kpis.completionRate}% rate</span>
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between text-xs text-txt-secondary">
            <span>Overdue Issues</span>
            <AlertTriangle className="h-4 w-4 text-status-urgent" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-normal tabular-nums text-txt-primary">
              {report.kpis.overdueIssues}
            </span>
            <span className="text-xs text-txt-muted">{report.kpis.overdueRate}% of open</span>
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between text-xs text-txt-secondary">
            <span>7d Throughput</span>
            <Gauge className="h-4 w-4 text-accent-hover" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-normal tabular-nums text-txt-primary">
              {report.kpis.completedLast7Days}
            </span>
            <span className="text-xs text-txt-muted">
              done / {report.kpis.createdLast7Days} new
            </span>
          </div>
        </Card>
      </div>

      {/* Primary Charts Row */}
      <div className="grid grid-cols-1 gap-3 xl:grid-cols-12">
        <div className="xl:col-span-7">
          <CompletionTrendsCard data={report.completionTrends} range={range} />
        </div>
        <div className="xl:col-span-5">
          <WeeklyActivityCard weeklyActivity={report.weeklyActivity} />
        </div>
      </div>

      {/* Health & Workload Row */}
      <div className="grid grid-cols-1 gap-3 xl:grid-cols-12">
        <div className="xl:col-span-6">
          <ProjectHealthCard projects={report.projectHealth} />
        </div>
        <div className="xl:col-span-6">
          <WorkloadDistributionCard
            developers={report.workload.developers}
            averageOpenPerDeveloper={report.workload.averageOpenPerDeveloper}
            imbalanceDetected={report.workload.imbalanceDetected}
            imbalanceSummary={report.workload.imbalanceSummary}
          />
        </div>
      </div>

      {/* Overdue & Deadlines + Weekly AI Summary */}
      <div className="grid grid-cols-1 gap-3 xl:grid-cols-12">
        <div className="xl:col-span-5">
          <OverdueAndDeadlinesCard
            overdueIssues={report.overdueIssues}
            upcomingDeadlines={report.upcomingDeadlines}
          />
        </div>
        <div className="xl:col-span-7">
          <WeeklySummaryCard
            workspaceId={workspaceId}
            projectId={selectedProjectId || undefined}
            range={range}
            scopeLabel={report.scopeLabel}
          />
        </div>
      </div>

      {/* Honest DORA Readiness Strip (no fabricated metrics before Day 33) */}
      <Card className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
        <div className="flex items-center gap-2.5 text-xs text-txt-secondary">
          <Rocket className="h-4 w-4 text-accent-hover" />
          <span>
            <strong className="font-medium text-txt-primary">DORA Delivery Metrics</strong> —
            inspect Deployment Frequency, Lead Time for Changes, Change Failure Rate, and Recovery
            Time from real <code className="font-mono">DeploymentEvent</code> records.
          </span>
        </div>
        <Button variant="secondary" size="sm" onClick={() => setSection("dora")}>
          Open DORA Metrics
        </Button>
      </Card>
    </section>
  );
}
