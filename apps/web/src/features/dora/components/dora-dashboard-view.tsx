"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  GitCommitHorizontal,
  Plus,
  RefreshCw,
  Rocket,
  ShieldAlert,
  TimerReset,
} from "lucide-react";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { SegmentedTabs } from "@/components/ui/segmented-tabs";
import { CardSkeleton, Skeleton } from "@/components/ui/skeleton";
import { getDoraMetrics, markDeploymentRecovered } from "@/lib/api/dora.api";
import { getApiErrorMessage } from "@/lib/api-client";
import type { AnalyticsRange, DoraPerformanceTier, ProjectDto } from "@/lib/types";
import { DoraTrendsChart } from "./dora-trends-chart";
import { GitHubActionsPanel } from "./github-actions-panel";
import { RecordDeploymentModal } from "./record-deployment-modal";

const RANGE_OPTIONS: Array<{ value: AnalyticsRange; label: string }> = [
  { value: "7d", label: "7D" },
  { value: "14d", label: "14D" },
  { value: "30d", label: "30D" },
  { value: "90d", label: "90D" },
];

const TIER_META: Record<
  DoraPerformanceTier,
  { tone: "success" | "accent" | "warning" | "danger" | "neutral"; label: string }
> = {
  ELITE: { tone: "success", label: "Elite" },
  HIGH: { tone: "accent", label: "High" },
  MEDIUM: { tone: "warning", label: "Medium" },
  LOW: { tone: "danger", label: "Low" },
  INSUFFICIENT_DATA: { tone: "neutral", label: "No data" },
};

function formatDurationMinutes(minutes: number | null): string {
  if (minutes === null) return "—";
  if (minutes < 60) return `${Math.round(minutes)}m`;
  const hours = minutes / 60;
  if (hours < 24) return `${hours.toFixed(1)}h`;
  return `${(hours / 24).toFixed(1)}d`;
}

export function DoraDashboardView({
  workspaceId,
  projects,
}: {
  workspaceId: string;
  projects: readonly ProjectDto[];
}) {
  const queryClient = useQueryClient();
  const [range, setRange] = useState<AnalyticsRange>("30d");
  const [selectedProjectId, setSelectedProjectId] = useState<string>("");
  const [environment, setEnvironment] = useState<string>("all");
  const [recordModalOpen, setRecordModalOpen] = useState(false);

  const doraQuery = useQuery({
    queryKey: ["dora", workspaceId, range, selectedProjectId || "all", environment],
    queryFn: () =>
      getDoraMetrics(workspaceId, {
        range,
        ...(selectedProjectId ? { projectId: selectedProjectId } : {}),
        environment,
      }),
    enabled: workspaceId.length > 0,
  });

  const recoverMutation = useMutation({
    mutationFn: (deploymentId: string) => markDeploymentRecovered(workspaceId, deploymentId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["dora", workspaceId] });
    },
  });

  if (doraQuery.isLoading) {
    return (
      <div className="space-y-5">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
        </div>
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (doraQuery.error || !doraQuery.data) {
    return (
      <EmptyState
        icon={AlertTriangle}
        title="Unable to load DORA metrics"
        description={
          doraQuery.error
            ? getApiErrorMessage(doraQuery.error)
            : "Select a workspace to inspect deployment performance."
        }
        action={
          <Button
            variant="secondary"
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            onClick={() => void doraQuery.refetch()}
          >
            Retry
          </Button>
        }
      />
    );
  }

  const report = doraQuery.data;
  const {
    deploymentFrequency,
    leadTimeForChanges,
    changeFailureRate,
    failedDeploymentRecoveryTime,
  } = report.metrics;
  const overallMeta = TIER_META[report.overallTier];

  return (
    <div className="space-y-5">
      {/* Filter & Action Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={overallMeta.tone}>Overall DORA Tier · {overallMeta.label}</Badge>
          <span className="text-xs text-txt-muted">
            Computed strictly from verified <code className="font-mono">DeploymentEvent</code>{" "}
            records ({report.scopeLabel})
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Filter DORA by project"
            value={selectedProjectId}
            onChange={(event) => setSelectedProjectId(event.target.value)}
            className="h-9 rounded-xl border border-border-subtle bg-surface px-3 text-xs text-txt-primary outline-none focus:border-accent-primary"
          >
            <option value="">All workspace projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.key} — {p.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter DORA by environment"
            value={environment}
            onChange={(event) => setEnvironment(event.target.value)}
            className="h-9 rounded-xl border border-border-subtle bg-surface px-3 text-xs text-txt-primary outline-none focus:border-accent-primary"
          >
            <option value="all">All environments</option>
            <option value="production">production</option>
            <option value="staging">staging</option>
            <option value="preview">preview</option>
          </select>

          <SegmentedTabs
            ariaLabel="DORA metric window"
            value={range}
            onChange={setRange}
            items={RANGE_OPTIONS}
          />

          <Button
            variant="primary"
            size="sm"
            leftIcon={<Plus className="h-3.5 w-3.5" />}
            onClick={() => setRecordModalOpen(true)}
            disabled={projects.length === 0}
          >
            Record Deployment
          </Button>
        </div>
      </div>

      {/* Four Core DORA KPIs */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="p-4">
          <div className="flex items-center justify-between text-xs text-txt-secondary">
            <span className="flex items-center gap-1.5">
              <Rocket className="h-3.5 w-3.5 text-txt-muted" />
              Deployment Frequency
            </span>
            <Badge tone={TIER_META[deploymentFrequency.rating].tone}>
              {TIER_META[deploymentFrequency.rating].label}
            </Badge>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-normal tabular-nums text-txt-primary">
              {deploymentFrequency.deploymentsPerWeek}
            </span>
            <span className="text-xs text-txt-muted">/ week</span>
          </div>
          <p className="mt-1.5 text-[11px] text-txt-muted">
            {deploymentFrequency.totalDeployments} deployment(s) in {range} (
            {deploymentFrequency.deploymentsPerDay}/day)
          </p>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between text-xs text-txt-secondary">
            <span className="flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-txt-muted" />
              Lead Time for Changes
            </span>
            <Badge tone={TIER_META[leadTimeForChanges.rating].tone}>
              {TIER_META[leadTimeForChanges.rating].label}
            </Badge>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-normal tabular-nums text-txt-primary">
              {formatDurationMinutes(leadTimeForChanges.medianMinutes)}
            </span>
            <span className="text-xs text-txt-muted">median</span>
          </div>
          <p className="mt-1.5 text-[11px] text-txt-muted">
            {leadTimeForChanges.sampleSize > 0
              ? `Avg ${formatDurationMinutes(leadTimeForChanges.averageMinutes)} across ${leadTimeForChanges.sampleSize} release(s)`
              : "Add commit timestamps to compute lead time"}
          </p>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between text-xs text-txt-secondary">
            <span className="flex items-center gap-1.5">
              <ShieldAlert className="h-3.5 w-3.5 text-txt-muted" />
              Change Failure Rate
            </span>
            <Badge tone={TIER_META[changeFailureRate.rating].tone}>
              {TIER_META[changeFailureRate.rating].label}
            </Badge>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-normal tabular-nums text-txt-primary">
              {changeFailureRate.ratePct !== null ? `${changeFailureRate.ratePct}%` : "—"}
            </span>
            <span className="text-xs text-txt-muted">failed</span>
          </div>
          <p className="mt-1.5 text-[11px] text-txt-muted">
            {changeFailureRate.failedDeployments} failed or rolled back of{" "}
            {changeFailureRate.totalDeployments} deploy(s)
          </p>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between text-xs text-txt-secondary">
            <span className="flex items-center gap-1.5">
              <TimerReset className="h-3.5 w-3.5 text-txt-muted" />
              Failed Recovery (MTTR)
            </span>
            <Badge tone={TIER_META[failedDeploymentRecoveryTime.rating].tone}>
              {TIER_META[failedDeploymentRecoveryTime.rating].label}
            </Badge>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-normal tabular-nums text-txt-primary">
              {formatDurationMinutes(failedDeploymentRecoveryTime.medianMinutes)}
            </span>
            <span className="text-xs text-txt-muted">median</span>
          </div>
          <p className="mt-1.5 text-[11px] text-txt-muted">
            {failedDeploymentRecoveryTime.unresolvedIncidentsCount > 0
              ? `${failedDeploymentRecoveryTime.unresolvedIncidentsCount} unresolved failure(s) open`
              : failedDeploymentRecoveryTime.sampleSize > 0
                ? `${failedDeploymentRecoveryTime.sampleSize} incident(s) recovered cleanly`
                : "No failed deployments recorded in window"}
          </p>
        </Card>
      </div>

      {/* Trends Chart + Benchmark Reference */}
      <div className="grid grid-cols-1 gap-3 xl:grid-cols-12">
        <div className="xl:col-span-7">
          <DoraTrendsChart trends={report.trends} range={range} />
        </div>

        <Card className="flex flex-col justify-between xl:col-span-5">
          <CardHeader className="pb-2">
            <div className="space-y-0.5">
              <CardTitle>DORA Benchmark Bands</CardTitle>
              <CardDescription>
                Accelerate industry tiers applied to your active window
              </CardDescription>
            </div>
          </CardHeader>

          <CardContent className="space-y-2.5 pt-2 text-xs">
            <div className="flex items-center justify-between rounded-xl border border-border-subtle bg-sidebar/60 px-3 py-2">
              <span className="text-txt-secondary">Deployment Frequency</span>
              <span className="font-mono text-[11px] text-txt-primary">
                Elite ≥1/day · High ≥1/wk
              </span>
            </div>
            <div className="flex items-center justify-between rounded-xl border border-border-subtle bg-sidebar/60 px-3 py-2">
              <span className="text-txt-secondary">Lead Time for Changes</span>
              <span className="font-mono text-[11px] text-txt-primary">
                Elite &lt;24h · High ≤7d
              </span>
            </div>
            <div className="flex items-center justify-between rounded-xl border border-border-subtle bg-sidebar/60 px-3 py-2">
              <span className="text-txt-secondary">Change Failure Rate</span>
              <span className="font-mono text-[11px] text-txt-primary">Elite ≤5% · High ≤10%</span>
            </div>
            <div className="flex items-center justify-between rounded-xl border border-border-subtle bg-sidebar/60 px-3 py-2">
              <span className="text-txt-secondary">Recovery Time (MTTR)</span>
              <span className="font-mono text-[11px] text-txt-primary">
                Elite &lt;1h · High &lt;24h
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Deployment Events Table */}
      <Card>
        <CardHeader className="items-center pb-3">
          <div className="space-y-0.5">
            <CardTitle>Deployment Events Ledger</CardTitle>
            <CardDescription>
              Audit trail of manual and GitHub Actions deployment records
            </CardDescription>
          </div>
          <span className="font-mono text-[11px] text-txt-muted">
            {report.recentDeployments.length} record(s)
          </span>
        </CardHeader>

        <CardContent className="overflow-x-auto px-0 pb-2">
          {report.recentDeployments.length === 0 ? (
            <div className="px-5 py-6">
              <EmptyState
                icon={Rocket}
                title="No deployment events recorded"
                description="Record your first deployment manually or connect GitHub Actions below to unlock real DORA telemetry."
                action={
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => setRecordModalOpen(true)}
                    disabled={projects.length === 0}
                  >
                    Record First Deployment
                  </Button>
                }
              />
            </div>
          ) : (
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-border-subtle text-[11px] font-medium text-txt-muted">
                  <th className="py-2.5 pl-5 pr-3">Project / Release</th>
                  <th className="px-3 py-2.5">Env</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5">Source</th>
                  <th className="px-3 py-2.5">Lead Time</th>
                  <th className="px-3 py-2.5">Recovery</th>
                  <th className="py-2.5 pl-3 pr-5 text-right">Deployed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {report.recentDeployments.slice(0, 25).map((dep) => {
                  const statusTone =
                    dep.status === "SUCCESS"
                      ? "success"
                      : dep.status === "ROLLED_BACK"
                        ? "warning"
                        : "danger";

                  return (
                    <tr key={dep.id} className="transition-colors hover:bg-elevated/40">
                      <td className="py-3 pl-5 pr-3">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[11px] text-txt-muted">
                            {dep.projectKey}
                          </span>
                          <span className="inline-flex items-center gap-1 font-mono text-[11px] text-txt-primary">
                            <GitCommitHorizontal className="h-3 w-3 text-txt-muted" />
                            {dep.commitSha.slice(0, 7)}
                          </span>
                          {dep.versionTag ? <Badge tone="neutral">{dep.versionTag}</Badge> : null}
                        </div>
                      </td>

                      <td className="px-3 py-3 font-mono text-[11px] text-txt-secondary">
                        {dep.environment}
                      </td>

                      <td className="px-3 py-3">
                        <Badge tone={statusTone}>{dep.status}</Badge>
                      </td>

                      <td className="px-3 py-3">
                        <Badge tone={dep.source === "GITHUB_ACTIONS" ? "accent" : "neutral"}>
                          {dep.source === "GITHUB_ACTIONS" ? "GitHub Actions" : "Manual"}
                        </Badge>
                      </td>

                      <td className="px-3 py-3 font-mono text-[11px] text-txt-secondary tabular-nums">
                        {formatDurationMinutes(dep.leadTimeMinutes)}
                      </td>

                      <td className="px-3 py-3">
                        {dep.status === "SUCCESS" ? (
                          <span className="text-[11px] text-txt-muted">—</span>
                        ) : dep.recoverySource === "UNRESOLVED" ? (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => recoverMutation.mutate(dep.id)}
                            disabled={recoverMutation.isPending}
                            leftIcon={<CheckCircle2 className="h-3 w-3 text-status-done" />}
                          >
                            Mark Recovered
                          </Button>
                        ) : (
                          <span className="font-mono text-[11px] text-status-done tabular-nums">
                            {formatDurationMinutes(dep.recoveryTimeMinutes)}
                            {dep.recoverySource === "NEXT_SUCCESS" ? " (auto)" : ""}
                          </span>
                        )}
                      </td>

                      <td className="py-3 pl-3 pr-5 text-right font-mono text-[11px] text-txt-muted">
                        {new Date(dep.deployedAt).toLocaleString()}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      <GitHubActionsPanel
        webhookPath={report.githubIntegration.webhookPath}
        signatureHeader={report.githubIntegration.signatureHeader}
        secretConfigured={report.githubIntegration.secretConfigured}
        defaultProjectKey={projects[0]?.key ?? "CORE"}
      />

      <RecordDeploymentModal
        open={recordModalOpen}
        onClose={() => setRecordModalOpen(false)}
        workspaceId={workspaceId}
        projects={projects}
      />
    </div>
  );
}
