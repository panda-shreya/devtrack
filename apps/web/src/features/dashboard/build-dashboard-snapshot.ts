import { describeActivityAction } from "@/lib/format-activity";
import type { IssueDto, ProjectDto, WorkspaceActivityDto } from "@/lib/types";
import type {
  DashboardRange,
  DashboardSnapshot,
  DeadlineItem,
  HeatmapLevel,
  ProjectProgressItem,
} from "./types";

function formatShortDate(iso: string | null): string {
  if (!iso) return "No deadline";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return "Invalid date";
  return parsed.toLocaleDateString("en-US", { month: "short", day: "2-digit" });
}

function getDueLabel(dueDate: string): { label: string; isOverdue: boolean } {
  const due = new Date(dueDate).getTime();
  const now = Date.now();
  const diffDays = Math.round((due - now) / (24 * 60 * 60 * 1000));
  if (diffDays < 0) {
    return { label: `${Math.abs(diffDays)}d overdue`, isOverdue: true };
  }
  if (diffDays === 0) {
    return { label: "Due today", isOverdue: false };
  }
  return { label: `In ${diffDays}d`, isOverdue: false };
}

export function buildDashboardSnapshotFromApi(
  range: DashboardRange,
  projects: readonly ProjectDto[],
  issues: readonly IssueDto[],
  workspaceActivities: readonly WorkspaceActivityDto[] = [],
): DashboardSnapshot {
  const now = Date.now();
  const activeProjects = projects.filter((p) => p.status === "ACTIVE").length;
  const openIssues = issues.filter((i) => i.status !== "DONE").length;
  const inProgressIssues = issues.filter((i) => i.status === "IN_PROGRESS").length;
  const completedIssues = issues.filter((i) => i.status === "DONE").length;
  const overdueIssuesList = issues.filter(
    (i) => i.status !== "DONE" && i.dueDate !== null && new Date(i.dueDate).getTime() < now,
  );
  const overdueIssues = overdueIssuesList.length;

  const totalCount = issues.length;
  const completionPct = totalCount > 0 ? Math.round((completedIssues / totalCount) * 100) : 100;
  const overduePenalty = totalCount > 0 ? Math.round((overdueIssues / totalCount) * 40) : 0;
  const healthScore = Math.max(0, Math.min(100, completionPct - overduePenalty));

  const projectItems: ProjectProgressItem[] = projects.slice(0, 6).map((project) => {
    const projectIssues = issues.filter((i) => i.projectId === project.id);
    const done = projectIssues.filter((i) => i.status === "DONE").length;
    const total = projectIssues.length;
    const hasOverdue = projectIssues.some(
      (i) => i.status !== "DONE" && i.dueDate !== null && new Date(i.dueDate).getTime() < now,
    );

    const health: ProjectProgressItem["health"] =
      project.status === "COMPLETED"
        ? "COMPLETED"
        : project.status === "ON_HOLD" || hasOverdue
          ? "AT_RISK"
          : "ON_TRACK";

    return {
      id: project.id,
      key: project.key,
      name: project.name,
      health,
      completedCount: done,
      totalCount: total,
      deadline: formatShortDate(project.deadline),
      leadName: project.leadName ?? (project.leadId ? "Assigned Lead" : "Unassigned"),
    };
  });

  const deadlines: DeadlineItem[] = issues
    .filter((i) => i.status !== "DONE" && i.dueDate !== null)
    .sort((a, b) => new Date(a.dueDate ?? 0).getTime() - new Date(b.dueDate ?? 0).getTime())
    .slice(0, 5)
    .map((issue) => {
      const due = getDueLabel(issue.dueDate ?? "");
      return {
        id: issue.id,
        key: issue.key,
        title: issue.title,
        priority: issue.priority,
        status: issue.status,
        assigneeName: issue.assigneeName ?? (issue.assigneeId ? "Assigned" : "Unassigned"),
        dueLabel: due.label,
        isOverdue: due.isOverdue,
      };
    });

  const recentActivity =
    workspaceActivities.length > 0
      ? workspaceActivities.slice(0, 6).map((act) => ({
          id: act.id,
          actorName: act.actorName,
          action: describeActivityAction(act.action, act.metadata, act.issueKey),
          targetKey: act.issueKey ?? "WORKSPACE",
          timestamp: formatShortDate(act.createdAt),
        }))
      : [...issues]
          .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
          .slice(0, 5)
          .map((issue) => ({
            id: issue.id,
            actorName: issue.assigneeName ?? issue.reporterName,
            action: `status: ${issue.status}`,
            targetKey: issue.key,
            timestamp: formatShortDate(issue.updatedAt),
          }));

  const statusCounts = {
    BACKLOG: issues.filter((i) => i.status === "BACKLOG").length,
    TODO: issues.filter((i) => i.status === "TODO").length,
    IN_PROGRESS: issues.filter((i) => i.status === "IN_PROGRESS").length,
    IN_REVIEW: issues.filter((i) => i.status === "IN_REVIEW").length,
    DONE: completedIssues,
  };

  const priorityCounts = {
    URGENT: issues.filter((i) => i.priority === "URGENT").length,
    HIGH: issues.filter((i) => i.priority === "HIGH").length,
    MEDIUM: issues.filter((i) => i.priority === "MEDIUM").length,
    LOW: issues.filter((i) => i.priority === "LOW").length,
  };

  // Build activity heatmap matrix strictly from issue creation/update timestamps (7 days x 6 time buckets)
  const slots = ["00:00", "04:00", "08:00", "12:00", "16:00", "20:00"] as const;
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
  const bucketCounts = Array.from({ length: 6 }, () => Array<number>(7).fill(0));

  for (const issue of issues) {
    const dt = new Date(issue.updatedAt);
    if (Number.isNaN(dt.getTime())) continue;
    const slotIdx = Math.min(5, Math.floor(dt.getUTCHours() / 4));
    const dayIdx = dt.getUTCDay();
    const row = bucketCounts[slotIdx];
    if (row && dayIdx >= 0 && dayIdx < 7) {
      row[dayIdx] = (row[dayIdx] ?? 0) + 1;
    }
  }

  const levels: HeatmapLevel[][] = bucketCounts.map((row) =>
    row.map((count) => {
      if (count >= 4) return 3;
      if (count >= 2) return 2;
      if (count >= 1) return 1;
      return 0;
    }),
  );

  const velocity = [
    {
      period: "Current",
      opened: openIssues,
      completed: completedIssues,
      blocked: overdueIssues,
    },
  ];

  const workload = [
    {
      engineer: "Workspace Total",
      inProgress: inProgressIssues,
      inReview: statusCounts.IN_REVIEW,
      completed: completedIssues,
    },
  ];

  return {
    range,
    kpis: {
      totalProjects: projects.length,
      activeProjects,
      openIssues,
      openIssuesDelta: openIssues,
      inProgressIssues,
      completedIssues,
      completedDelta: completionPct,
      completionDeltaLabel: `${completedIssues}/${totalCount || 0} done`,
      overdueIssues,
      overdueDelta: overdueIssues,
      overdueThresholdLabel: `${overdueIssues} past due`,
    },
    velocity,
    workload,
    projects: projectItems,
    deadlines,
    recentActivity,
    heatmap: {
      slots,
      days,
      levels,
    },
    timeSplit: [
      {
        label: "Active",
        pct: totalCount > 0 ? Math.round((openIssues / totalCount) * 100) : 0,
        tone: "violet",
      },
      { label: "Done", pct: totalCount > 0 ? completionPct : 0, tone: "green" },
      {
        label: "Backlog",
        pct: totalCount > 0 ? Math.round((statusCounts.BACKLOG / totalCount) * 100) : 0,
        tone: "gray",
      },
    ],
    forecast:
      totalCount === 0
        ? "Create your first project and issue to track real workspace delivery metrics."
        : `${completedIssues} of ${totalCount} issues completed across ${projects.length} project(s); ${overdueIssues} overdue.`,
    deliveryHealth: {
      throughputPct: completionPct,
      riskIndex: Math.min(100, overdueIssues * 20),
      warning:
        overdueIssues > 0
          ? `${overdueIssues} issue(s) have passed their due date and need attention.`
          : "No overdue issues detected in the active workspace.",
    },
    distribution: {
      byStatus: [
        { label: "Backlog", count: statusCounts.BACKLOG },
        { label: "Todo", count: statusCounts.TODO },
        { label: "In Progress", count: statusCounts.IN_PROGRESS },
        { label: "In Review", count: statusCounts.IN_REVIEW },
        { label: "Done", count: statusCounts.DONE },
      ],
      byPriority: [
        { label: "Urgent", count: priorityCounts.URGENT },
        { label: "High", count: priorityCounts.HIGH },
        { label: "Medium", count: priorityCounts.MEDIUM },
        { label: "Low", count: priorityCounts.LOW },
      ],
      note:
        totalCount === 0
          ? "No workspace issues recorded yet."
          : `Live PostgreSQL aggregation across ${totalCount} tracked issue(s).`,
    },
    healthScore,
    insight: {
      prefix: "Workspace tracks",
      highlight: `${projects.length} projects`,
      suffix: `and ${totalCount} issues (${completionPct}% completion rate).`,
      progressFilled: Math.max(1, Math.min(10, Math.round(completionPct / 10))),
      progressTotal: 10,
    },
  };
}
