"use client";

import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, ArrowUpRight, CheckCircle2, CircleDot, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useWorkspaceContext } from "@/components/layout/workspace-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { CardSkeleton, Skeleton } from "@/components/ui/skeleton";
import { listWorkspaceActivities } from "@/lib/api/activities.api";
import { listIssues } from "@/lib/api/issues.api";
import { listProjects } from "@/lib/api/projects.api";
import { getApiErrorMessage } from "@/lib/api-client";
import { buildDashboardSnapshotFromApi } from "../build-dashboard-snapshot";
import type { DashboardRange } from "../types";
import { ActivityFeedCard } from "./activity-feed-card";
import { ActivityHeatmapCard } from "./activity-heatmap-card";
import { DateRangePicker } from "./date-range-picker";
import { DeadlinesCard } from "./deadlines-card";
import { DeliveryHealthCard } from "./delivery-health-card";
import { HealthScoreCard } from "./health-score-card";
import { InsightHighlightCard } from "./insight-highlight-card";
import { IssueDistributionCard } from "./issue-distribution-card";
import { KpiCard } from "./kpi-card";
import { ProjectProgressCard } from "./project-progress-card";
import { VelocityChartCard } from "./velocity-chart-card";
import { WorkloadChartCard } from "./workload-chart-card";

export function DashboardView() {
  const { activeWorkspace } = useWorkspaceContext();
  const [range, setRange] = useState<DashboardRange>("30d");

  const workspaceId = activeWorkspace?.id ?? "";

  const projectsQuery = useQuery({
    queryKey: ["projects", workspaceId, "dashboard"],
    queryFn: () => listProjects(workspaceId, { page: 1, limit: 100 }),
    enabled: workspaceId.length > 0,
  });

  const issuesQuery = useQuery({
    queryKey: ["issues", workspaceId, "dashboard"],
    queryFn: () => listIssues(workspaceId, { page: 1, limit: 100 }),
    enabled: workspaceId.length > 0,
  });

  const activitiesQuery = useQuery({
    queryKey: ["workspace-activities", workspaceId, "dashboard"],
    queryFn: () => listWorkspaceActivities(workspaceId, { page: 1, limit: 8 }),
    enabled: workspaceId.length > 0,
  });

  const isLoading = projectsQuery.isLoading || issuesQuery.isLoading;
  const queryError = projectsQuery.error ?? issuesQuery.error;

  const snapshot = useMemo(() => {
    const projects = projectsQuery.data?.items ?? [];
    const issues = issuesQuery.data?.items ?? [];
    const activities = activitiesQuery.data?.items ?? [];
    return buildDashboardSnapshotFromApi(range, projects, issues, activities);
  }, [activitiesQuery.data?.items, issuesQuery.data?.items, projectsQuery.data?.items, range]);

  if (isLoading) {
    return (
      <section className="space-y-5">
        <div className="flex items-center justify-between gap-4">
          <Skeleton className="h-9 w-64" />
          <Skeleton className="h-10 w-40 rounded-full" />
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
        </div>
      </section>
    );
  }

  if (queryError) {
    return (
      <EmptyState
        icon={AlertTriangle}
        title="Unable to load dashboard metrics"
        description={getApiErrorMessage(queryError)}
        action={
          <Button
            variant="secondary"
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            onClick={() => {
              void projectsQuery.refetch();
              void issuesQuery.refetch();
            }}
          >
            Retry
          </Button>
        }
      />
    );
  }

  return (
    <section className="space-y-5">
      {/* Page Title Row matching Insighta */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-[26px] font-medium tracking-tight text-txt-primary">
            Engineering Overview
          </h1>
          <Badge tone="accent" className="font-mono text-[10px]">
            {activeWorkspace?.name ?? "Workspace"}
          </Badge>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <DateRangePicker value={range} onChange={setRange} />

          <Link
            href="/issues"
            className="inline-flex h-10 items-center gap-2 rounded-full border border-white/20 bg-gradient-to-b from-[#a594ff] to-[#7b61ff] px-5 text-[13px] font-medium text-white transition-all hover:brightness-105"
          >
            <span>New issue</span>
            <ArrowUpRight className="h-4 w-4" strokeWidth={2} />
          </Link>
        </div>
      </div>

      {/* Main 4-Column Asymmetric Bento Grid */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:auto-rows-min xl:grid-cols-4">
        {/* Row A: 3 KPI Cards + Tall Heatmap (spans Rows A & B) */}
        <KpiCard
          icon={CircleDot}
          label="Open Issues"
          value={String(snapshot.kpis.openIssues)}
          delta={snapshot.kpis.openIssuesDelta}
          href="/issues"
        />
        <KpiCard
          icon={CheckCircle2}
          label="Completed Tasks"
          value={String(snapshot.kpis.completedIssues)}
          delta={snapshot.kpis.completedDelta}
          href="/issues"
        />
        <KpiCard
          icon={AlertTriangle}
          label="Overdue Issues"
          value={String(snapshot.kpis.overdueIssues)}
          delta={snapshot.kpis.overdueDelta}
          positiveIsGood={false}
          href="/issues"
        />

        <div className="md:col-span-2 xl:col-span-1 xl:row-span-2">
          <ActivityHeatmapCard
            heatmap={snapshot.heatmap}
            timeSplit={snapshot.timeSplit}
            forecast={snapshot.forecast}
          />
        </div>

        {/* Row B: Velocity Chart (2 cols) + AI Delivery Health (1 col) */}
        <div className="md:col-span-2 xl:col-span-2">
          <VelocityChartCard data={snapshot.velocity} />
        </div>
        <div className="xl:col-span-1">
          <DeliveryHealthCard data={snapshot.deliveryHealth} />
        </div>

        {/* Row C: Insight Highlight (1 col) + Issue Distribution (2 cols) + Radial Health Score (1 col) */}
        <div className="xl:col-span-1">
          <InsightHighlightCard data={snapshot.insight} />
        </div>
        <div className="md:col-span-2 xl:col-span-2">
          <IssueDistributionCard data={snapshot.distribution} />
        </div>
        <div className="xl:col-span-1">
          <HealthScoreCard score={snapshot.healthScore} />
        </div>

        {/* Row D: Team Allocation + Project Portfolio */}
        <div className="md:col-span-2 xl:col-span-2">
          <WorkloadChartCard data={snapshot.workload} />
        </div>
        <div className="md:col-span-2 xl:col-span-2">
          <ProjectProgressCard projects={snapshot.projects} />
        </div>

        {/* Row E: Attention Queue + Activity Ledger */}
        <div className="md:col-span-2 xl:col-span-2">
          <DeadlinesCard items={snapshot.deadlines} />
        </div>
        <div className="md:col-span-2 xl:col-span-2">
          <ActivityFeedCard items={snapshot.recentActivity} />
        </div>
      </div>
    </section>
  );
}
