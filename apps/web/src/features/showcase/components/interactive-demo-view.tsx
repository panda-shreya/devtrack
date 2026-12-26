"use client";

import type { IssuePriority, IssueStatus } from "@devtrack/shared";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  CircleDot,
  FolderKanban,
  GitCommitHorizontal,
  LayoutGrid,
  Plus,
  Rocket,
  Search,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { AvatarStack } from "@/components/ui/avatar";
import { Badge, PriorityBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { SegmentedTabs } from "@/components/ui/segmented-tabs";
import { CompletionTrendsCard } from "@/features/analytics/components/completion-trends-card";
import { WorkloadDistributionCard } from "@/features/analytics/components/workload-distribution-card";
import { ActivityFeedCard } from "@/features/dashboard/components/activity-feed-card";
import { ActivityHeatmapCard } from "@/features/dashboard/components/activity-heatmap-card";
import { DateRangePicker } from "@/features/dashboard/components/date-range-picker";
import { DeadlinesCard } from "@/features/dashboard/components/deadlines-card";
import { DeliveryHealthCard } from "@/features/dashboard/components/delivery-health-card";
import { HealthScoreCard } from "@/features/dashboard/components/health-score-card";
import { InsightHighlightCard } from "@/features/dashboard/components/insight-highlight-card";
import { IssueDistributionCard } from "@/features/dashboard/components/issue-distribution-card";
import { KpiCard } from "@/features/dashboard/components/kpi-card";
import { ProjectProgressCard } from "@/features/dashboard/components/project-progress-card";
import { VelocityChartCard } from "@/features/dashboard/components/velocity-chart-card";
import { WorkloadChartCard } from "@/features/dashboard/components/workload-chart-card";
import { getMockDashboardSnapshot } from "@/features/dashboard/mock-dashboard-data";
import type { DashboardRange } from "@/features/dashboard/types";
import { DoraTrendsChart } from "@/features/dora/components/dora-trends-chart";
import { INITIAL_KANBAN_ISSUES, KANBAN_COLUMNS } from "@/features/kanban/mock-kanban-data";
import type { KanbanIssue } from "@/features/kanban/types";
import type {
  AnalyticsCompletionTrendPointDto,
  AnalyticsDeveloperWorkloadDto,
  DoraTrendBucketDto,
} from "@/lib/types";
import { PublicNavbar } from "./public-navbar";

type DemoTab = "overview" | "kanban" | "ai" | "analytics" | "dora";

const DEMO_TABS = [
  { value: "overview" as const, label: "Overview", icon: LayoutGrid },
  { value: "kanban" as const, label: "Kanban Board", icon: FolderKanban },
  { value: "ai" as const, label: "AI Triage", icon: Sparkles },
  { value: "analytics" as const, label: "Analytics", icon: BarChart3 },
  { value: "dora" as const, label: "DORA Metrics", icon: Rocket },
] as const;

const STATUS_ORDER: readonly IssueStatus[] = [
  "BACKLOG",
  "TODO",
  "IN_PROGRESS",
  "IN_REVIEW",
  "DONE",
];

const DEMO_TRENDS: AnalyticsCompletionTrendPointDto[] = [
  {
    period: "Nov 25",
    startDate: "2026-11-25",
    endDate: "2026-11-29",
    created: 5,
    completed: 4,
    netDelta: -1,
  },
  {
    period: "Nov 30",
    startDate: "2026-11-30",
    endDate: "2026-12-04",
    created: 6,
    completed: 7,
    netDelta: 1,
  },
  {
    period: "Dec 05",
    startDate: "2026-12-05",
    endDate: "2026-12-09",
    created: 4,
    completed: 6,
    netDelta: 2,
  },
  {
    period: "Dec 10",
    startDate: "2026-12-10",
    endDate: "2026-12-14",
    created: 7,
    completed: 8,
    netDelta: 1,
  },
  {
    period: "Dec 15",
    startDate: "2026-12-15",
    endDate: "2026-12-19",
    created: 5,
    completed: 9,
    netDelta: 4,
  },
];

const DEMO_WORKLOAD: AnalyticsDeveloperWorkloadDto[] = [
  {
    assigneeId: "u-2",
    assigneeName: "Ananya Rao",
    openIssues: 6,
    backlogIssues: 1,
    todoIssues: 2,
    inProgressIssues: 2,
    inReviewIssues: 1,
    completedIssues: 8,
    overdueIssues: 2,
    urgentIssues: 2,
    loadSharePct: 40,
    loadStatus: "OVERLOADED",
  },
  {
    assigneeId: "u-1",
    assigneeName: "Shrey Dev",
    openIssues: 4,
    backlogIssues: 1,
    todoIssues: 1,
    inProgressIssues: 1,
    inReviewIssues: 1,
    completedIssues: 11,
    overdueIssues: 0,
    urgentIssues: 1,
    loadSharePct: 27,
    loadStatus: "BALANCED",
  },
  {
    assigneeId: "u-3",
    assigneeName: "Maya Lin",
    openIssues: 3,
    backlogIssues: 0,
    todoIssues: 2,
    inProgressIssues: 1,
    inReviewIssues: 0,
    completedIssues: 9,
    overdueIssues: 0,
    urgentIssues: 0,
    loadSharePct: 20,
    loadStatus: "BALANCED",
  },
  {
    assigneeId: "u-4",
    assigneeName: "Rahul Verma",
    openIssues: 2,
    backlogIssues: 1,
    todoIssues: 0,
    inProgressIssues: 1,
    inReviewIssues: 0,
    completedIssues: 6,
    overdueIssues: 0,
    urgentIssues: 0,
    loadSharePct: 13,
    loadStatus: "BALANCED",
  },
];

const INITIAL_DEMO_DEPLOYMENTS: Array<{
  id: string;
  key: string;
  sha: string;
  tag: string;
  env: string;
  status: "SUCCESS" | "FAILED";
  leadMin: number;
  recoveryMin: number | null;
}> = [
  {
    id: "dep-1",
    key: "DEV",
    sha: "9f82a1c",
    tag: "v2.4.1",
    env: "production",
    status: "SUCCESS",
    leadMin: 74,
    recoveryMin: null,
  },
  {
    id: "dep-2",
    key: "API",
    sha: "4c10e8b",
    tag: "v2.4.0",
    env: "production",
    status: "FAILED",
    leadMin: 95,
    recoveryMin: 28,
  },
  {
    id: "dep-3",
    key: "DEV",
    sha: "7d33b42",
    tag: "v2.3.9",
    env: "production",
    status: "SUCCESS",
    leadMin: 62,
    recoveryMin: null,
  },
];

const DEMO_DORA_TRENDS: DoraTrendBucketDto[] = [
  {
    period: "Nov 25",
    startDate: "2026-11-25",
    endDate: "2026-11-29",
    total: 4,
    succeeded: 4,
    failed: 0,
    avgLeadTimeHours: 1.4,
    failureRatePct: 0,
  },
  {
    period: "Nov 30",
    startDate: "2026-11-30",
    endDate: "2026-12-04",
    total: 5,
    succeeded: 5,
    failed: 0,
    avgLeadTimeHours: 1.2,
    failureRatePct: 0,
  },
  {
    period: "Dec 05",
    startDate: "2026-12-05",
    endDate: "2026-12-09",
    total: 6,
    succeeded: 5,
    failed: 1,
    avgLeadTimeHours: 1.6,
    failureRatePct: 16.7,
  },
  {
    period: "Dec 10",
    startDate: "2026-12-10",
    endDate: "2026-12-14",
    total: 5,
    succeeded: 5,
    failed: 0,
    avgLeadTimeHours: 1.1,
    failureRatePct: 0,
  },
  {
    period: "Dec 15",
    startDate: "2026-12-15",
    endDate: "2026-12-19",
    total: 5,
    succeeded: 5,
    failed: 0,
    avgLeadTimeHours: 1.3,
    failureRatePct: 0,
  },
];

export function InteractiveDemoView() {
  const searchParams = useSearchParams();
  const initialParam = searchParams.get("tab");

  const [tab, setTab] = useState<DemoTab>(() => {
    if (
      initialParam === "overview" ||
      initialParam === "kanban" ||
      initialParam === "ai" ||
      initialParam === "analytics" ||
      initialParam === "dora"
    ) {
      return initialParam;
    }
    return "overview";
  });

  useEffect(() => {
    if (
      initialParam === "overview" ||
      initialParam === "kanban" ||
      initialParam === "ai" ||
      initialParam === "analytics" ||
      initialParam === "dora"
    ) {
      setTab(initialParam);
    }
  }, [initialParam]);

  // Overview state
  const [range, setRange] = useState<DashboardRange>("30d");
  const snapshot = useMemo(() => getMockDashboardSnapshot(range), [range]);

  // Interactive Kanban sandbox state
  const [kanbanIssues, setKanbanIssues] = useState<KanbanIssue[]>(() => [...INITIAL_KANBAN_ISSUES]);
  const [quickTitle, setQuickTitle] = useState("");
  const [kanbanSearch, setKanbanSearch] = useState("");
  const [priorityFilter, setPriorityFilter] = useState<IssuePriority | "ALL">("ALL");

  // Interactive AI triage sandbox state
  const [bugPrompt, setBugPrompt] = useState(
    "Customers get HTTP 500 when uploading profile images larger than 5MB over slow connections, while 1MB uploads succeed.",
  );
  const [parsedDraft, setParsedDraft] = useState<{
    title: string;
    category: string;
    priority: IssuePriority;
    severity: string;
    duplicateNote: string;
    reasons: string[];
  } | null>(null);
  const [addedToBoardBanner, setAddedToBoardBanner] = useState<string | null>(null);

  // Interactive DORA simulator state
  const [deployments, setDeployments] = useState(INITIAL_DEMO_DEPLOYMENTS);

  const moveKanbanCard = (id: string, delta: -1 | 1) => {
    setKanbanIssues((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const idx = STATUS_ORDER.indexOf(item.status);
        const nextStatus = STATUS_ORDER[idx + delta];
        if (!nextStatus) return item;
        return { ...item, status: nextStatus };
      }),
    );
  };

  const addSandboxTask = () => {
    const trimmed = quickTitle.trim();
    if (trimmed.length < 3) return;
    const nextNum = 120 + kanbanIssues.length;
    setKanbanIssues((prev) => [
      {
        id: `demo-${Date.now()}`,
        key: `DEV-${nextNum}`,
        title: trimmed,
        description: "Created inside the interactive browser sandbox.",
        status: "TODO",
        priority: "HIGH",
        category: "Engineering",
        dueLabel: "In 3d",
        isOverdue: false,
        subtasksDone: 0,
        subtasksTotal: 2,
        commentsCount: 0,
        attachmentsCount: 0,
        assignees: [{ id: "u-1", name: "Shrey Dev" }],
      },
      ...prev,
    ]);
    setQuickTitle("");
  };

  const runDemoAiTriage = () => {
    const lower = bugPrompt.toLowerCase();
    const isAuth = /auth|jwt|login|token|session/.test(lower);
    const isUpload = /upload|image|avatar|5mb|file|multer/.test(lower);
    const isWebhookApi = /webhook|payment|billing|retry|stripe|endpoint|rate limit/.test(lower);
    const isDb = /sql|postgres|query|prisma|index/.test(lower);
    const isLatency = /timeout|slow|latency|stall|30s|storm/.test(lower);

    const category = isAuth
      ? "AUTHENTICATION"
      : isWebhookApi
        ? "API"
        : isDb
          ? "DATABASE"
          : isLatency
            ? "PERFORMANCE"
            : "BACKEND";

    const isCritical = isAuth || /500|crash|outage|payment|storm|data loss/.test(lower);
    const primaryReason = isWebhookApi
      ? "Detected webhook retry / external API reliability keywords in the report."
      : isAuth
        ? "Identified authentication session / token rotation race condition."
        : isUpload
          ? "Identified multipart upload size boundary or payload handling issue."
          : isDb
            ? "Identified database query / index execution bottleneck."
            : isLatency
              ? "Detected latency / timeout degradation affecting request completion."
              : "Extracted failure symptoms and component scope from description text.";

    setAddedToBoardBanner(null);
    setParsedDraft({
      title: isAuth
        ? "Resolve concurrent JWT refresh token rotation failure"
        : isUpload
          ? "Handle oversized multipart avatar uploads gracefully"
          : isWebhookApi
            ? "Add bounded backoff and idempotency for timing-out webhook retries"
            : isDb
              ? "Optimize filtered issue lookup with composite index"
              : bugPrompt.trim().slice(0, 72) || "Investigate reported engineering defect",
      category,
      priority: isCritical ? "URGENT" : "HIGH",
      severity: isCritical ? "CRITICAL" : "HIGH",
      duplicateNote: isAuth
        ? "Semantic similarity 0.89 with API-089 (possible duplicate)"
        : isUpload
          ? "Semantic similarity 0.82 with DEV-106 (attachment middleware)"
          : "No close duplicate above 0.72 similarity threshold",
      reasons: [
        primaryReason,
        "Compared description against existing workspace backlog before saving.",
        "Human review required prior to adding into the sprint Kanban board.",
      ],
    });
  };

  const approveDraftToKanban = () => {
    if (!parsedDraft) return;
    const key = `AI-${24 + kanbanIssues.length}`;
    setKanbanIssues((prev) => [
      {
        id: `ai-demo-${Date.now()}`,
        key,
        title: parsedDraft.title,
        description: bugPrompt,
        status: "TODO",
        priority: parsedDraft.priority,
        category: parsedDraft.category,
        dueLabel: "In 2d",
        isOverdue: false,
        subtasksDone: 0,
        subtasksTotal: 3,
        commentsCount: 0,
        attachmentsCount: 0,
        assignees: [{ id: "u-4", name: "Rahul Verma" }],
      },
      ...prev,
    ]);
    setAddedToBoardBanner(`${key} approved and added to Demo Kanban -> To do`);
  };

  const simulateDeployment = (status: "SUCCESS" | "FAILED") => {
    const sha = Math.random().toString(16).slice(2, 9);
    setDeployments((prev) => [
      {
        id: `dep-${Date.now()}`,
        key: "DEV",
        sha,
        tag: `v2.4.${prev.length + 1}`,
        env: "production",
        status,
        leadMin: status === "SUCCESS" ? 58 : 82,
        recoveryMin: status === "FAILED" ? null : null,
      },
      ...prev,
    ]);
  };

  const doraFailedCount = deployments.filter((d) => d.status === "FAILED").length;
  const doraFailureRate =
    deployments.length > 0 ? ((doraFailedCount / deployments.length) * 100).toFixed(1) : "0.0";

  return (
    <div className="min-h-screen bg-canvas text-txt-primary">
      <PublicNavbar />

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        {/* Sandbox Notice & Auth Bridge */}
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-[20px] border border-border-strong bg-surface px-5 py-3.5">
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-accent-hover" />
              <span className="text-xs font-medium text-txt-primary">
                Interactive Workspace Demo
              </span>
              <Badge tone="accent">Browser Sandbox · No Login Required</Badge>
            </div>
            <p className="text-[11px] text-txt-muted">
              Click through live dashboards, move Kanban cards, test AI bug structuring, and
              simulate DORA releases — or sign in for PostgreSQL + Redis + Socket.IO persistence.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/login"
              className="inline-flex h-8 items-center rounded-full border border-border-strong px-3.5 text-xs font-medium text-txt-primary hover:bg-elevated"
            >
              Sign In
            </Link>
            <Link
              href="/register"
              className="inline-flex h-8 items-center gap-1 rounded-full bg-white px-4 text-xs font-semibold text-black hover:opacity-90"
            >
              <span>Create Account</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        {/* Workspace View Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <SegmentedTabs
            ariaLabel="Interactive demo views"
            value={tab}
            onChange={setTab}
            items={DEMO_TABS}
          />

          {tab === "overview" ? <DateRangePicker value={range} onChange={setRange} /> : null}
        </div>

        {/* Tab 1: Overview Dashboard */}
        {tab === "overview" ? (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:auto-rows-min xl:grid-cols-4">
            <KpiCard
              icon={CircleDot}
              label="Open Issues"
              value={String(snapshot.kpis.openIssues)}
              delta={snapshot.kpis.openIssuesDelta}
              href="/demo?tab=kanban"
            />
            <KpiCard
              icon={CheckCircle2}
              label="Completed Tasks"
              value={String(snapshot.kpis.completedIssues)}
              delta={snapshot.kpis.completedDelta}
              href="/demo?tab=kanban"
            />
            <KpiCard
              icon={AlertTriangle}
              label="Overdue Issues"
              value={String(snapshot.kpis.overdueIssues)}
              delta={snapshot.kpis.overdueDelta}
              positiveIsGood={false}
              href="/demo?tab=analytics"
            />
            <div className="md:col-span-2 xl:col-span-1 xl:row-span-2">
              <ActivityHeatmapCard
                heatmap={snapshot.heatmap}
                timeSplit={snapshot.timeSplit}
                forecast={snapshot.forecast}
              />
            </div>

            <div className="md:col-span-2 xl:col-span-2">
              <VelocityChartCard data={snapshot.velocity} />
            </div>
            <div className="xl:col-span-1">
              <DeliveryHealthCard data={snapshot.deliveryHealth} />
            </div>

            <div className="xl:col-span-1">
              <InsightHighlightCard data={snapshot.insight} />
            </div>
            <div className="md:col-span-2 xl:col-span-2">
              <IssueDistributionCard data={snapshot.distribution} />
            </div>
            <div className="xl:col-span-1">
              <HealthScoreCard score={snapshot.healthScore} href="/demo?tab=analytics" />
            </div>

            <div className="md:col-span-2 xl:col-span-2">
              <WorkloadChartCard data={snapshot.workload} />
            </div>
            <div className="md:col-span-2 xl:col-span-2">
              <ProjectProgressCard projects={snapshot.projects} href="/demo?tab=kanban" />
            </div>

            <div className="md:col-span-2 xl:col-span-2">
              <DeadlinesCard items={snapshot.deadlines} href="/demo?tab=kanban" />
            </div>
            <div className="md:col-span-2 xl:col-span-2">
              <ActivityFeedCard items={snapshot.recentActivity} />
            </div>
          </div>
        ) : null}

        {/* Tab 2: Interactive Kanban Board */}
        {tab === "kanban" ? (
          <div className="space-y-4">
            <Card className="space-y-3 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-1 items-center gap-2">
                  <input
                    type="text"
                    value={quickTitle}
                    onChange={(e) => setQuickTitle(e.target.value)}
                    placeholder="Add a sandbox task to To do..."
                    className="h-9 max-w-md flex-1 rounded-xl border border-border-subtle bg-sidebar px-3 text-xs text-txt-primary placeholder:text-txt-muted focus:border-border-focus focus:outline-none"
                  />
                  <Button
                    variant="primary"
                    size="sm"
                    leftIcon={<Plus className="h-3.5 w-3.5" />}
                    onClick={addSandboxTask}
                  >
                    Add Demo Task
                  </Button>
                </div>
                <span className="text-xs text-txt-muted">
                  Use &larr; / &rarr; controls on cards to transition statuses
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-3">
                <div className="relative min-w-[220px] max-w-sm flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-txt-muted" />
                  <input
                    type="search"
                    value={kanbanSearch}
                    onChange={(e) => setKanbanSearch(e.target.value)}
                    placeholder="Search demo cards by key or title..."
                    aria-label="Search sandbox Kanban cards"
                    className="h-8 w-full rounded-full border border-border-subtle bg-sidebar pl-8 pr-3 text-xs text-txt-primary placeholder:text-txt-muted focus:border-border-focus focus:outline-none"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {(["ALL", "URGENT", "HIGH", "MEDIUM", "LOW"] as const).map((level) => (
                    <button
                      key={level}
                      type="button"
                      onClick={() => setPriorityFilter(level)}
                      className={`rounded-full border px-2.5 py-1 font-mono text-[10px] transition-colors ${
                        priorityFilter === level
                          ? "border-white bg-white font-semibold text-black"
                          : "border-border-subtle bg-sidebar text-txt-secondary hover:border-border-strong hover:text-txt-primary"
                      }`}
                    >
                      {level}
                    </button>
                  ))}
                </div>
              </div>
            </Card>

            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
              {KANBAN_COLUMNS.map((col) => {
                const normalizedSearch = kanbanSearch.trim().toLowerCase();
                const colIssues = kanbanIssues.filter((i) => {
                  if (i.status !== col.id) return false;
                  if (priorityFilter !== "ALL" && i.priority !== priorityFilter) return false;
                  if (
                    normalizedSearch &&
                    !i.title.toLowerCase().includes(normalizedSearch) &&
                    !i.key.toLowerCase().includes(normalizedSearch)
                  ) {
                    return false;
                  }
                  return true;
                });
                const colIdx = STATUS_ORDER.indexOf(col.id);

                return (
                  <div
                    key={col.id}
                    className="flex flex-col rounded-[18px] border border-border-subtle bg-sidebar/50 p-3"
                  >
                    <div className="mb-3 flex items-center justify-between px-1">
                      <div className="flex items-center gap-2">
                        <span className={`h-2 w-2 rounded-full ${col.dotColorClass}`} />
                        <span className="text-xs font-medium text-txt-primary">{col.label}</span>
                      </div>
                      <Badge tone="neutral" className="font-mono text-[10px]">
                        {colIssues.length}
                      </Badge>
                    </div>

                    <div className="space-y-2.5">
                      {colIssues.map((issue) => (
                        <div
                          key={issue.id}
                          className="space-y-2.5 rounded-xl border border-border-subtle bg-surface p-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[10px] text-txt-muted">
                              {issue.key}
                            </span>
                            <PriorityBadge priority={issue.priority} />
                          </div>
                          <p className="text-xs font-medium leading-snug text-txt-primary">
                            {issue.title}
                          </p>
                          <div className="flex items-center justify-between pt-1">
                            <AvatarStack members={issue.assignees} />
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={colIdx <= 0}
                                onClick={() => moveKanbanCard(issue.id, -1)}
                                aria-label="Move card left"
                                className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-border-subtle text-txt-secondary hover:bg-elevated disabled:opacity-30"
                              >
                                <ArrowLeft className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                disabled={colIdx >= STATUS_ORDER.length - 1}
                                onClick={() => moveKanbanCard(issue.id, 1)}
                                aria-label="Move card right"
                                className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-border-subtle text-txt-secondary hover:bg-elevated disabled:opacity-30"
                              >
                                <ArrowRight className="h-3 w-3" />
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}

        {/* Tab 3: Interactive AI Triage & Duplicate Showcase */}
        {tab === "ai" ? (
          <div className="grid gap-4 lg:grid-cols-12">
            <Card className="lg:col-span-6">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-sm">
                  <Sparkles className="h-4 w-4 text-accent-hover" />
                  <span>Unstructured Bug Report → Structured Issue</span>
                </CardTitle>
                <CardDescription>
                  Test how DevTrack structures messy bug descriptions and checks duplicates before
                  human approval
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <textarea
                  rows={5}
                  value={bugPrompt}
                  onChange={(e) => setBugPrompt(e.target.value)}
                  className="w-full rounded-xl border border-border-subtle bg-sidebar p-3 text-xs text-txt-primary focus:border-border-focus focus:outline-none"
                />
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={runDemoAiTriage}
                    leftIcon={<Sparkles className="h-3.5 w-3.5" />}
                  >
                    Run Demo AI Analysis
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      setBugPrompt(
                        "Concurrent JWT token refresh requests return 401 and log mobile users out.",
                      )
                    }
                  >
                    Try Auth Preset
                  </Button>
                </div>
              </CardContent>
            </Card>

            <Card className="lg:col-span-6">
              <CardHeader>
                <CardTitle className="text-sm">Human-Review Structured Draft</CardTitle>
                <CardDescription>
                  Preview structured fields, duplicate warning, and priority justification
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {!parsedDraft ? (
                  <p className="rounded-xl border border-border-subtle bg-sidebar p-4 text-xs text-txt-secondary">
                    Click <strong className="text-txt-primary">Run Demo AI Analysis</strong> on the
                    left to inspect the structured output.
                  </p>
                ) : (
                  <div className="space-y-3 rounded-xl border border-border-strong bg-sidebar p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-medium text-txt-primary">
                        {parsedDraft.title}
                      </span>
                      <PriorityBadge priority={parsedDraft.priority} />
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Badge tone="accent">{parsedDraft.category}</Badge>
                      <Badge tone="warning">{parsedDraft.severity}</Badge>
                    </div>
                    <p className="font-mono text-[11px] text-amber-300">
                      {parsedDraft.duplicateNote}
                    </p>
                    <ul className="space-y-1 text-xs text-txt-secondary">
                      {parsedDraft.reasons.map((r) => (
                        <li key={r}>• {r}</li>
                      ))}
                    </ul>

                    {addedToBoardBanner ? (
                      <div className="flex items-center justify-between rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
                        <span>{addedToBoardBanner}</span>
                        <button
                          type="button"
                          onClick={() => setTab("kanban")}
                          className="font-medium underline"
                        >
                          View Board
                        </button>
                      </div>
                    ) : (
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={approveDraftToKanban}
                        leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                      >
                        Approve &amp; Add to Demo Kanban
                      </Button>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        ) : null}

        {/* Tab 4: Analytics Preview */}
        {tab === "analytics" ? (
          <div className="grid gap-3 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <CompletionTrendsCard data={DEMO_TRENDS} range="30d" />
            </div>
            <div className="lg:col-span-5">
              <WorkloadDistributionCard
                developers={DEMO_WORKLOAD}
                averageOpenPerDeveloper={3.8}
                imbalanceDetected
                imbalanceSummary="Ananya Rao holds 6 open issues (2 overdue) vs team average 3.8 — rebalance 1-2 items."
              />
            </div>
          </div>
        ) : null}

        {/* Tab 5: DORA Metrics Simulator */}
        {tab === "dora" ? (
          <div className="space-y-4">
            <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="space-y-0.5">
                <p className="text-xs font-medium text-txt-primary">
                  Interactive DORA Telemetry Simulator
                </p>
                <p className="text-[11px] text-txt-muted">
                  Trigger simulated production deployments to see real-time DORA recalculation.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => simulateDeployment("SUCCESS")}
                  leftIcon={<Rocket className="h-3.5 w-3.5" />}
                >
                  Simulate Clean Deploy
                </Button>
                <Button variant="secondary" size="sm" onClick={() => simulateDeployment("FAILED")}>
                  Simulate Failed Deploy
                </Button>
              </div>
            </Card>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <Card className="p-4">
                <span className="text-xs text-txt-muted">Deployment Frequency</span>
                <p className="mt-2 text-3xl font-normal tabular-nums text-txt-primary">
                  {deployments.length}
                </p>
                <p className="mt-1 text-[11px] text-txt-muted">production releases logged</p>
              </Card>
              <Card className="p-4">
                <span className="text-xs text-txt-muted">Lead Time for Changes</span>
                <p className="mt-2 text-3xl font-normal tabular-nums text-txt-primary">74m</p>
                <p className="mt-1 text-[11px] text-txt-muted">median commit -&gt; prod</p>
              </Card>
              <Card className="p-4">
                <span className="text-xs text-txt-muted">Change Failure Rate</span>
                <p className="mt-2 text-3xl font-normal tabular-nums text-txt-primary">
                  {doraFailureRate}%
                </p>
                <p className="mt-1 text-[11px] text-txt-muted">
                  {doraFailedCount} failed of {deployments.length}
                </p>
              </Card>
              <Card className="p-4">
                <span className="text-xs text-txt-muted">Failed Recovery (MTTR)</span>
                <p className="mt-2 text-3xl font-normal tabular-nums text-txt-primary">28m</p>
                <p className="mt-1 text-[11px] text-txt-muted">median incident recovery</p>
              </Card>
            </div>

            <div className="grid gap-3 lg:grid-cols-12">
              <div className="lg:col-span-7">
                <DoraTrendsChart trends={DEMO_DORA_TRENDS} range="30d" />
              </div>

              <Card className="lg:col-span-5">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm">Demo Deployment Events Ledger</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  {deployments.slice(0, 6).map((dep) => (
                    <div
                      key={dep.id}
                      className="flex items-center justify-between rounded-xl border border-border-subtle bg-sidebar px-3 py-2 text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[11px] text-txt-muted">{dep.key}</span>
                        <span className="inline-flex items-center gap-1 font-mono text-[11px] text-txt-primary">
                          <GitCommitHorizontal className="h-3 w-3 text-txt-muted" />
                          {dep.sha}
                        </span>
                        <Badge tone="neutral">{dep.tag}</Badge>
                      </div>
                      <Badge tone={dep.status === "SUCCESS" ? "success" : "danger"}>
                        {dep.status}
                      </Badge>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </div>
          </div>
        ) : null}
      </main>
    </div>
  );
}
