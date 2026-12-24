import type { IssuePriority, IssueSeverity, IssueStatus } from "@devtrack/shared";
import { NoopCacheStore, type CacheStatus, type CacheStore } from "../../utils/cache.js";
import { CACHE_TTL_SECONDS, cacheKeys } from "../../utils/cache-keys.js";
import { NotFoundError } from "../../utils/errors.js";
import type {
  AIServiceClient,
  AITelemetryRecord,
  ProjectAssistantAnswerRecord,
} from "../ai/client.js";
import { buildAuthorizedProjectContextSnapshot } from "../ai/project-context.js";
import type { IssueRepository } from "../issues/repository.js";
import type { ProjectRepository } from "../projects/repository.js";
import type {
  AnalyticsActivityRecord,
  AnalyticsIssueRecord,
  AnalyticsProjectRecord,
  AnalyticsRepository,
} from "./repository.js";
import type { AnalyticsRange } from "./validator.js";

const DAY_MS = 24 * 60 * 60 * 1000;

export interface AnalyticsKpis {
  totalProjects: number;
  activeProjects: number;
  totalIssues: number;
  openIssues: number;
  completedIssues: number;
  overdueIssues: number;
  blockedOrCriticalIssues: number;
  completionRate: number;
  overdueRate: number;
  createdLast7Days: number;
  completedLast7Days: number;
  overallHealthScore: number;
  overallHealthStatus: "HEALTHY" | "AT_RISK" | "CRITICAL" | "EMPTY";
}

export interface OverdueIssueItem {
  id: string;
  key: string;
  title: string;
  projectId: string;
  projectKey: string;
  projectName: string;
  priority: IssuePriority;
  severity: IssueSeverity;
  status: IssueStatus;
  assigneeId: string | null;
  assigneeName: string | null;
  dueDate: string;
  daysOverdue: number;
}

export interface UpcomingDeadlineItem {
  id: string;
  key: string;
  title: string;
  projectId: string;
  projectKey: string;
  projectName: string;
  priority: IssuePriority;
  status: IssueStatus;
  assigneeName: string | null;
  dueDate: string;
  daysRemaining: number;
}

export type WorkloadLoadStatus = "BALANCED" | "ELEVATED" | "OVERLOADED";

export interface DeveloperWorkloadItem {
  assigneeId: string | null;
  assigneeName: string;
  openIssues: number;
  backlogIssues: number;
  todoIssues: number;
  inProgressIssues: number;
  inReviewIssues: number;
  completedIssues: number;
  overdueIssues: number;
  urgentIssues: number;
  loadSharePct: number;
  loadStatus: WorkloadLoadStatus;
}

export interface WorkloadSummary {
  developers: DeveloperWorkloadItem[];
  assignedOpenTotal: number;
  unassignedOpenTotal: number;
  averageOpenPerDeveloper: number;
  imbalanceDetected: boolean;
  imbalanceSummary: string;
}

export interface CompletionTrendPoint {
  period: string;
  startDate: string;
  endDate: string;
  created: number;
  completed: number;
  netDelta: number;
}

export type ProjectHealthStatus = "HEALTHY" | "AT_RISK" | "CRITICAL" | "COMPLETED";
export type DeadlineProximityStatus =
  "COMPLETED" | "PAST_DUE" | "DUE_SOON" | "ON_SCHEDULE" | "NO_DEADLINE";

export interface ProjectHealthItem {
  id: string;
  key: string;
  name: string;
  projectStatus: string;
  leadName: string | null;
  deadline: string | null;
  daysToDeadline: number | null;
  deadlineProximity: DeadlineProximityStatus;
  totalIssues: number;
  openIssues: number;
  completedIssues: number;
  overdueIssues: number;
  blockedOrCriticalIssues: number;
  completionRate: number;
  healthScore: number;
  healthStatus: ProjectHealthStatus;
  riskDrivers: string[];
}

export interface WeeklyActivityDayItem {
  date: string;
  dayName: string;
  issuesCreated: number;
  statusChanges: number;
  commentsAdded: number;
  otherEvents: number;
  total: number;
}

export interface WeeklyActivitySummary {
  totalEvents7d: number;
  issuesCreated7d: number;
  statusChanges7d: number;
  commentsAdded7d: number;
  byDay: WeeklyActivityDayItem[];
  heatmapSlots: readonly string[];
  heatmapDays: readonly string[];
  heatmapMatrix: number[][];
}

export interface WorkspaceAnalyticsReport {
  workspaceId: string;
  projectId: string | null;
  scopeLabel: string;
  range: AnalyticsRange;
  generatedAt: string;
  kpis: AnalyticsKpis;
  statusBreakdown: Record<IssueStatus, number>;
  priorityBreakdown: Record<IssuePriority, number>;
  overdueIssues: OverdueIssueItem[];
  upcomingDeadlines: UpcomingDeadlineItem[];
  workload: WorkloadSummary;
  completionTrends: CompletionTrendPoint[];
  projectHealth: ProjectHealthItem[];
  weeklyActivity: WeeklyActivitySummary;
}

export interface CachedAnalyticsReportResult {
  report: WorkspaceAnalyticsReport;
  cacheStatus: CacheStatus;
}

export interface WeeklyAnalyticsSummaryResult {
  weekKey: string;
  scopeLabel: string;
  range: AnalyticsRange;
  generatedAt: string;
  metrics: {
    totalProjects: number;
    openIssues: number;
    completedIssues: number;
    overdueIssues: number;
    blockedOrCriticalIssues: number;
    completionRate: number;
    overallHealthScore: number;
    createdLast7Days: number;
    completedLast7Days: number;
    imbalanceDetected: boolean;
  };
  analyticsHighlights: string[];
  narrative: ProjectAssistantAnswerRecord;
  method: "llm" | "heuristic";
  telemetry: AITelemetryRecord;
}

const RANGE_BUCKET_CONFIG: Record<AnalyticsRange, { totalDays: number; bucketDays: number }> = {
  "7d": { totalDays: 7, bucketDays: 1 },
  "14d": { totalDays: 14, bucketDays: 2 },
  "30d": { totalDays: 30, bucketDays: 5 },
  "90d": { totalDays: 90, bucketDays: 15 },
};

const PRIORITY_WEIGHT: Record<IssuePriority, number> = {
  URGENT: 4,
  HIGH: 3,
  MEDIUM: 2,
  LOW: 1,
};

function isBlockedOrCritical(issue: AnalyticsIssueRecord): boolean {
  if (issue.status === "DONE") return false;
  const hasBlockedLabel = issue.labelNames.some((name) => {
    const lower = name.toLowerCase();
    return lower.includes("block");
  });
  return hasBlockedLabel || issue.priority === "URGENT" || issue.severity === "CRITICAL";
}

function formatIsoDay(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

function formatShortPeriodLabel(startMs: number, bucketDays: number): string {
  const start = new Date(startMs);
  const label = start.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
  if (bucketDays === 1) return label;
  return `${label}`;
}

function startOfUtcDayMs(nowMs: number): number {
  const d = new Date(nowMs);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

function buildCompletionTimestampMap(
  issues: readonly AnalyticsIssueRecord[],
  activities: readonly AnalyticsActivityRecord[],
): Map<string, number> {
  const completedAt = new Map<string, number>();

  for (const act of activities) {
    if (!act.issueId || act.action !== "ISSUE_STATUS_CHANGED") continue;
    const nextStatus =
      act.metadata && typeof act.metadata.to === "string"
        ? act.metadata.to
        : act.metadata && typeof act.metadata.status === "string"
          ? act.metadata.status
          : null;
    if (nextStatus === "DONE") {
      completedAt.set(act.issueId, act.createdAt.getTime());
    }
  }

  for (const issue of issues) {
    if (issue.status === "DONE" && !completedAt.has(issue.id)) {
      completedAt.set(issue.id, issue.updatedAt.getTime());
    }
  }

  return completedAt;
}

function computeOverdueAndDeadlines(
  issues: readonly AnalyticsIssueRecord[],
  nowMs: number,
): {
  overdueIssues: OverdueIssueItem[];
  upcomingDeadlines: UpcomingDeadlineItem[];
} {
  const overdueIssues: OverdueIssueItem[] = [];
  const upcomingDeadlines: UpcomingDeadlineItem[] = [];
  const horizonMs = nowMs + 14 * DAY_MS;

  for (const issue of issues) {
    if (issue.status === "DONE" || !issue.dueDate) continue;
    const dueMs = issue.dueDate.getTime();
    if (dueMs < nowMs) {
      const daysOverdue = Math.max(1, Math.ceil((nowMs - dueMs) / DAY_MS));
      overdueIssues.push({
        id: issue.id,
        key: issue.key,
        title: issue.title,
        projectId: issue.projectId,
        projectKey: issue.projectKey,
        projectName: issue.projectName,
        priority: issue.priority,
        severity: issue.severity,
        status: issue.status,
        assigneeId: issue.assigneeId,
        assigneeName: issue.assigneeName,
        dueDate: issue.dueDate.toISOString(),
        daysOverdue,
      });
    } else if (dueMs <= horizonMs) {
      const daysRemaining = Math.max(0, Math.ceil((dueMs - nowMs) / DAY_MS));
      upcomingDeadlines.push({
        id: issue.id,
        key: issue.key,
        title: issue.title,
        projectId: issue.projectId,
        projectKey: issue.projectKey,
        projectName: issue.projectName,
        priority: issue.priority,
        status: issue.status,
        assigneeName: issue.assigneeName,
        dueDate: issue.dueDate.toISOString(),
        daysRemaining,
      });
    }
  }

  overdueIssues.sort(
    (a, b) =>
      PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority] || b.daysOverdue - a.daysOverdue,
  );
  upcomingDeadlines.sort((a, b) => a.daysRemaining - b.daysRemaining);

  return { overdueIssues, upcomingDeadlines };
}

function computeWorkloadDistribution(
  issues: readonly AnalyticsIssueRecord[],
  nowMs: number,
): WorkloadSummary {
  const buckets = new Map<
    string,
    {
      assigneeId: string | null;
      assigneeName: string;
      openIssues: number;
      backlogIssues: number;
      todoIssues: number;
      inProgressIssues: number;
      inReviewIssues: number;
      completedIssues: number;
      overdueIssues: number;
      urgentIssues: number;
    }
  >();

  let assignedOpenTotal = 0;
  let unassignedOpenTotal = 0;

  for (const issue of issues) {
    const key = issue.assigneeId ?? "unassigned";
    const entry = buckets.get(key) ?? {
      assigneeId: issue.assigneeId,
      assigneeName: issue.assigneeName ?? "Unassigned",
      openIssues: 0,
      backlogIssues: 0,
      todoIssues: 0,
      inProgressIssues: 0,
      inReviewIssues: 0,
      completedIssues: 0,
      overdueIssues: 0,
      urgentIssues: 0,
    };

    if (issue.status === "DONE") {
      entry.completedIssues += 1;
    } else {
      entry.openIssues += 1;
      if (issue.assigneeId) {
        assignedOpenTotal += 1;
      } else {
        unassignedOpenTotal += 1;
      }
      if (issue.status === "BACKLOG") entry.backlogIssues += 1;
      if (issue.status === "TODO") entry.todoIssues += 1;
      if (issue.status === "IN_PROGRESS") entry.inProgressIssues += 1;
      if (issue.status === "IN_REVIEW") entry.inReviewIssues += 1;

      if (issue.dueDate && issue.dueDate.getTime() < nowMs) {
        entry.overdueIssues += 1;
      }
      if (issue.priority === "URGENT" || issue.severity === "CRITICAL") {
        entry.urgentIssues += 1;
      }
    }

    buckets.set(key, entry);
  }

  const assignedDevs = Array.from(buckets.values()).filter((item) => item.assigneeId !== null);
  const totalOpenAll = assignedOpenTotal + unassignedOpenTotal;
  const averageOpenPerDeveloper =
    assignedDevs.length > 0 ? Number((assignedOpenTotal / assignedDevs.length).toFixed(1)) : 0;

  const developers: DeveloperWorkloadItem[] = Array.from(buckets.values())
    .map((item) => {
      let loadStatus: WorkloadLoadStatus = "BALANCED";
      if (item.assigneeId !== null) {
        if (
          item.openIssues >= 6 ||
          item.overdueIssues >= 2 ||
          (averageOpenPerDeveloper > 0 &&
            item.openIssues >= Math.max(3, Math.ceil(averageOpenPerDeveloper * 1.5)))
        ) {
          loadStatus = "OVERLOADED";
        } else if (
          item.openIssues >= 4 ||
          (averageOpenPerDeveloper > 0 && item.openIssues > averageOpenPerDeveloper * 1.2)
        ) {
          loadStatus = "ELEVATED";
        }
      }

      return {
        ...item,
        loadSharePct: totalOpenAll > 0 ? Math.round((item.openIssues / totalOpenAll) * 100) : 0,
        loadStatus,
      };
    })
    .sort((a, b) => {
      if (a.assigneeId === null && b.assigneeId !== null) return 1;
      if (a.assigneeId !== null && b.assigneeId === null) return -1;
      return b.openIssues - a.openIssues || b.overdueIssues - a.overdueIssues;
    });

  const assignedCounts = assignedDevs.map((d) => d.openIssues);
  const maxOpenLoad = assignedCounts.length > 0 ? Math.max(...assignedCounts) : 0;
  const minOpenLoad = assignedCounts.length > 0 ? Math.min(...assignedCounts) : 0;
  const overloadedDevs = developers.filter((d) => d.loadStatus === "OVERLOADED");
  const imbalanceDetected =
    overloadedDevs.length > 0 || (assignedDevs.length >= 2 && maxOpenLoad - minOpenLoad >= 3);

  let imbalanceSummary = "Workload is evenly distributed across active developers.";
  if (assignedDevs.length === 0 && unassignedOpenTotal > 0) {
    imbalanceSummary = `${unassignedOpenTotal} open issue(s) remain unassigned without an active owner.`;
  } else if (imbalanceDetected && overloadedDevs.length > 0) {
    imbalanceSummary = `${overloadedDevs.map((d) => d.assigneeName).join(", ")} carry elevated/overloaded queues (max ${maxOpenLoad} open vs avg ${averageOpenPerDeveloper}).`;
  } else if (imbalanceDetected) {
    imbalanceSummary = `Open issue spread ranges from ${minOpenLoad} to ${maxOpenLoad} across engineers (avg ${averageOpenPerDeveloper}).`;
  }

  return {
    developers,
    assignedOpenTotal,
    unassignedOpenTotal,
    averageOpenPerDeveloper,
    imbalanceDetected,
    imbalanceSummary,
  };
}

function computeCompletionTrends(
  issues: readonly AnalyticsIssueRecord[],
  completionMap: Map<string, number>,
  range: AnalyticsRange,
  nowMs: number,
): CompletionTrendPoint[] {
  const { totalDays, bucketDays } = RANGE_BUCKET_CONFIG[range];
  const todayStart = startOfUtcDayMs(nowMs);
  const windowEnd = todayStart + DAY_MS;
  const windowStart = windowEnd - totalDays * DAY_MS;
  const bucketCount = Math.ceil(totalDays / bucketDays);

  const points: CompletionTrendPoint[] = [];

  for (let i = 0; i < bucketCount; i++) {
    const startMs = windowStart + i * bucketDays * DAY_MS;
    const endMs = Math.min(windowEnd, startMs + bucketDays * DAY_MS);

    let created = 0;
    let completed = 0;

    for (const issue of issues) {
      const createdMs = issue.createdAt.getTime();
      if (createdMs >= startMs && createdMs < endMs) {
        created += 1;
      }
      const doneMs = completionMap.get(issue.id);
      if (doneMs !== undefined && doneMs >= startMs && doneMs < endMs) {
        completed += 1;
      }
    }

    points.push({
      period: formatShortPeriodLabel(startMs, bucketDays),
      startDate: formatIsoDay(startMs),
      endDate: formatIsoDay(endMs - 1),
      created,
      completed,
      netDelta: completed - created,
    });
  }

  return points;
}

function computeProjectHealth(
  projects: readonly AnalyticsProjectRecord[],
  issues: readonly AnalyticsIssueRecord[],
  nowMs: number,
): ProjectHealthItem[] {
  const byProject = new Map<string, AnalyticsIssueRecord[]>();
  for (const issue of issues) {
    const list = byProject.get(issue.projectId) ?? [];
    list.push(issue);
    byProject.set(issue.projectId, list);
  }

  return projects
    .map((project) => {
      const projIssues = byProject.get(project.id) ?? [];
      const totalIssues = projIssues.length;
      let completedIssues = 0;
      let openIssues = 0;
      let overdueIssues = 0;
      let blockedOrCriticalIssues = 0;

      for (const issue of projIssues) {
        if (issue.status === "DONE") {
          completedIssues += 1;
        } else {
          openIssues += 1;
          if (issue.dueDate && issue.dueDate.getTime() < nowMs) {
            overdueIssues += 1;
          }
          if (isBlockedOrCritical(issue)) {
            blockedOrCriticalIssues += 1;
          }
        }
      }

      const completionRate =
        totalIssues > 0
          ? Math.round((completedIssues / totalIssues) * 100)
          : project.status === "COMPLETED"
            ? 100
            : 100;

      const daysToDeadline = project.deadline
        ? Math.ceil((project.deadline.getTime() - nowMs) / DAY_MS)
        : null;

      let deadlineProximity: DeadlineProximityStatus = "NO_DEADLINE";
      if (project.status === "COMPLETED") {
        deadlineProximity = "COMPLETED";
      } else if (daysToDeadline !== null) {
        if (daysToDeadline < 0 && openIssues > 0) {
          deadlineProximity = "PAST_DUE";
        } else if (daysToDeadline <= 7 && openIssues > 0) {
          deadlineProximity = "DUE_SOON";
        } else {
          deadlineProximity = "ON_SCHEDULE";
        }
      }

      const riskDrivers: string[] = [];
      let healthScore = 100;
      let healthStatus: ProjectHealthStatus;

      if (project.status === "COMPLETED") {
        healthStatus = "COMPLETED";
      } else {
        if (overdueIssues > 0) {
          const overdueRatio = totalIssues > 0 ? overdueIssues / totalIssues : 0;
          const penalty = Math.min(40, Math.round(overdueRatio * 55 + overdueIssues * 5));
          healthScore -= penalty;
          riskDrivers.push(`${overdueIssues} overdue issue(s)`);
        }
        if (blockedOrCriticalIssues > 0) {
          const penalty = Math.min(25, blockedOrCriticalIssues * 8);
          healthScore -= penalty;
          riskDrivers.push(`${blockedOrCriticalIssues} blocked/urgent open issue(s)`);
        }
        if (deadlineProximity === "PAST_DUE") {
          healthScore -= 20;
          riskDrivers.push(`Target deadline passed (${Math.abs(daysToDeadline ?? 0)}d ago)`);
        } else if (deadlineProximity === "DUE_SOON" && completionRate < 75) {
          healthScore -= 12;
          riskDrivers.push(`Deadline in ${daysToDeadline}d at ${completionRate}% completion`);
        }
        if (project.status === "ON_HOLD") {
          healthScore -= 10;
          riskDrivers.push("Project currently on hold");
        }
        if (openIssues >= 5 && completionRate < 50) {
          healthScore -= Math.min(15, Math.round((100 - completionRate) * 0.15));
          riskDrivers.push(`${openIssues} remaining open issue(s) (${completionRate}% done)`);
        }

        healthScore = Math.max(0, Math.min(100, healthScore));
        healthStatus = healthScore >= 75 ? "HEALTHY" : healthScore >= 45 ? "AT_RISK" : "CRITICAL";
        if (riskDrivers.length === 0) {
          riskDrivers.push(
            totalIssues === 0 ? "No active risks recorded yet" : "Delivery metrics on track",
          );
        }
      }

      return {
        id: project.id,
        key: project.key,
        name: project.name,
        projectStatus: project.status,
        leadName: project.leadName,
        deadline: project.deadline ? project.deadline.toISOString() : null,
        daysToDeadline,
        deadlineProximity,
        totalIssues,
        openIssues,
        completedIssues,
        overdueIssues,
        blockedOrCriticalIssues,
        completionRate,
        healthScore,
        healthStatus,
        riskDrivers,
      };
    })
    .sort((a, b) => a.healthScore - b.healthScore);
}

function computeWeeklyActivity(
  activities: readonly AnalyticsActivityRecord[],
  nowMs: number,
): WeeklyActivitySummary {
  const slots = ["00:00", "04:00", "08:00", "12:00", "16:00", "20:00"] as const;
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
  const heatmapMatrix = Array.from({ length: 6 }, () => Array<number>(7).fill(0));

  const todayStart = startOfUtcDayMs(nowMs);
  const weekStart = todayStart - 6 * DAY_MS;

  const dayBuckets: WeeklyActivityDayItem[] = [];
  const byDateMap = new Map<string, WeeklyActivityDayItem>();

  for (let i = 0; i < 7; i++) {
    const dayMs = weekStart + i * DAY_MS;
    const dateIso = formatIsoDay(dayMs);
    const dayName = new Date(dayMs).toLocaleDateString("en-US", {
      weekday: "short",
      timeZone: "UTC",
    });
    const entry: WeeklyActivityDayItem = {
      date: dateIso,
      dayName,
      issuesCreated: 0,
      statusChanges: 0,
      commentsAdded: 0,
      otherEvents: 0,
      total: 0,
    };
    dayBuckets.push(entry);
    byDateMap.set(dateIso, entry);
  }

  let totalEvents7d = 0;
  let issuesCreated7d = 0;
  let statusChanges7d = 0;
  let commentsAdded7d = 0;

  for (const act of activities) {
    const ts = act.createdAt.getTime();
    if (ts < weekStart) continue;

    totalEvents7d += 1;
    const dateIso = formatIsoDay(ts);
    const bucket = byDateMap.get(dateIso);

    if (act.action === "ISSUE_CREATED") {
      issuesCreated7d += 1;
      if (bucket) bucket.issuesCreated += 1;
    } else if (act.action === "ISSUE_STATUS_CHANGED") {
      statusChanges7d += 1;
      if (bucket) bucket.statusChanges += 1;
    } else if (act.action === "COMMENT_ADDED") {
      commentsAdded7d += 1;
      if (bucket) bucket.commentsAdded += 1;
    } else if (bucket) {
      bucket.otherEvents += 1;
    }

    if (bucket) {
      bucket.total += 1;
    }

    const dt = new Date(ts);
    const slotIdx = Math.min(5, Math.floor(dt.getUTCHours() / 4));
    const dayIdx = dt.getUTCDay();
    const row = heatmapMatrix[slotIdx];
    if (row && dayIdx >= 0 && dayIdx < 7) {
      row[dayIdx] = (row[dayIdx] ?? 0) + 1;
    }
  }

  return {
    totalEvents7d,
    issuesCreated7d,
    statusChanges7d,
    commentsAdded7d,
    byDay: dayBuckets,
    heatmapSlots: slots,
    heatmapDays: days,
    heatmapMatrix,
  };
}

function getIsoWeekKey(nowMs: number): string {
  const date = new Date(nowMs);
  const utc = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((utc.getTime() - yearStart.getTime()) / DAY_MS + 1) / 7);
  return `${utc.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

export class AnalyticsService {
  constructor(
    private readonly analyticsRepository: AnalyticsRepository,
    private readonly projectRepository?: ProjectRepository,
    private readonly issueRepository?: IssueRepository,
    private readonly aiClient?: AIServiceClient,
    private readonly cache: CacheStore = new NoopCacheStore(),
  ) {}

  async getWorkspaceAnalytics(
    workspaceId: string,
    input: { range: AnalyticsRange; projectId?: string | undefined },
  ): Promise<CachedAnalyticsReportResult> {
    const cacheKey = cacheKeys.analytics(workspaceId, input.range, input.projectId);
    const { value, cacheStatus } = await this.cache.getOrSet<WorkspaceAnalyticsReport>(
      cacheKey,
      CACHE_TTL_SECONDS.ANALYTICS_REPORT,
      async () => this.computeAnalyticsReport(workspaceId, input),
    );

    return { report: value, cacheStatus };
  }

  private async computeAnalyticsReport(
    workspaceId: string,
    input: { range: AnalyticsRange; projectId?: string | undefined },
  ): Promise<WorkspaceAnalyticsReport> {
    const nowMs = Date.now();
    const { totalDays } = RANGE_BUCKET_CONFIG[input.range];
    const lookbackDays = Math.max(totalDays + 1, 14);
    const activitySince = new Date(nowMs - lookbackDays * DAY_MS);

    const dataset = await this.analyticsRepository.loadDataset(workspaceId, {
      projectId: input.projectId,
      activitySince,
    });

    if (input.projectId && dataset.projects.length === 0) {
      throw new NotFoundError("Project was not found in this workspace");
    }

    const statusBreakdown: Record<IssueStatus, number> = {
      BACKLOG: 0,
      TODO: 0,
      IN_PROGRESS: 0,
      IN_REVIEW: 0,
      DONE: 0,
    };
    const priorityBreakdown: Record<IssuePriority, number> = {
      LOW: 0,
      MEDIUM: 0,
      HIGH: 0,
      URGENT: 0,
    };

    let openIssues = 0;
    let completedIssues = 0;
    let blockedOrCriticalIssues = 0;

    const last7dStart = nowMs - 7 * DAY_MS;
    const completionMap = buildCompletionTimestampMap(dataset.issues, dataset.activities);
    let createdLast7Days = 0;
    let completedLast7Days = 0;

    for (const issue of dataset.issues) {
      statusBreakdown[issue.status] += 1;
      priorityBreakdown[issue.priority] += 1;

      if (issue.createdAt.getTime() >= last7dStart) {
        createdLast7Days += 1;
      }

      if (issue.status === "DONE") {
        completedIssues += 1;
        const doneMs = completionMap.get(issue.id);
        if (doneMs !== undefined && doneMs >= last7dStart) {
          completedLast7Days += 1;
        }
      } else {
        openIssues += 1;
        if (isBlockedOrCritical(issue)) {
          blockedOrCriticalIssues += 1;
        }
      }
    }

    const { overdueIssues, upcomingDeadlines } = computeOverdueAndDeadlines(dataset.issues, nowMs);
    const workload = computeWorkloadDistribution(dataset.issues, nowMs);
    const completionTrends = computeCompletionTrends(
      dataset.issues,
      completionMap,
      input.range,
      nowMs,
    );
    const projectHealth = computeProjectHealth(dataset.projects, dataset.issues, nowMs);
    const weeklyActivity = computeWeeklyActivity(dataset.activities, nowMs);

    const totalIssues = dataset.issues.length;
    const completionRate = totalIssues > 0 ? Math.round((completedIssues / totalIssues) * 100) : 0;
    const overdueRate = openIssues > 0 ? Math.round((overdueIssues.length / openIssues) * 100) : 0;

    const activeHealthProjects = projectHealth.filter((p) => p.projectStatus !== "COMPLETED");
    const overallHealthScore =
      activeHealthProjects.length > 0
        ? Math.round(
            activeHealthProjects.reduce((acc, p) => acc + p.healthScore, 0) /
              activeHealthProjects.length,
          )
        : projectHealth.length > 0
          ? 100
          : 0;

    const overallHealthStatus: AnalyticsKpis["overallHealthStatus"] =
      dataset.projects.length === 0 && totalIssues === 0
        ? "EMPTY"
        : overallHealthScore >= 75
          ? "HEALTHY"
          : overallHealthScore >= 45
            ? "AT_RISK"
            : "CRITICAL";

    const scopedProject = input.projectId ? dataset.projects[0] : null;
    const scopeLabel = scopedProject
      ? `${scopedProject.key} — ${scopedProject.name}`
      : "Workspace-wide";

    return {
      workspaceId,
      projectId: input.projectId ?? null,
      scopeLabel,
      range: input.range,
      generatedAt: new Date(nowMs).toISOString(),
      kpis: {
        totalProjects: dataset.projects.length,
        activeProjects: dataset.projects.filter((p) => p.status === "ACTIVE").length,
        totalIssues,
        openIssues,
        completedIssues,
        overdueIssues: overdueIssues.length,
        blockedOrCriticalIssues,
        completionRate,
        overdueRate,
        createdLast7Days,
        completedLast7Days,
        overallHealthScore,
        overallHealthStatus,
      },
      statusBreakdown,
      priorityBreakdown,
      overdueIssues,
      upcomingDeadlines,
      workload,
      completionTrends,
      projectHealth,
      weeklyActivity,
    };
  }

  async generateWeeklySummary(
    workspaceId: string,
    input: {
      range: AnalyticsRange;
      projectId?: string | undefined;
      mode: "auto" | "llm" | "heuristic";
    },
    requestId: string,
  ): Promise<WeeklyAnalyticsSummaryResult> {
    if (!this.projectRepository || !this.issueRepository || !this.aiClient) {
      throw new Error("Weekly summary dependencies are not configured");
    }

    const [{ report }, snapshot] = await Promise.all([
      this.getWorkspaceAnalytics(workspaceId, {
        range: input.range,
        projectId: input.projectId,
      }),
      buildAuthorizedProjectContextSnapshot(
        workspaceId,
        this.projectRepository,
        this.issueRepository,
        input.projectId,
      ),
    ]);

    const atRiskProjects = report.projectHealth.filter(
      (p) => p.healthStatus === "AT_RISK" || p.healthStatus === "CRITICAL",
    );

    const analyticsHighlights: string[] = [
      `7-day throughput: ${report.kpis.completedLast7Days} issue(s) completed vs ${report.kpis.createdLast7Days} created (${report.kpis.completionRate}% overall completion).`,
      `Health index: ${report.kpis.overallHealthScore}/100 (${report.kpis.overallHealthStatus}) across ${report.kpis.totalProjects} project(s), with ${report.kpis.overdueIssues} overdue and ${report.kpis.blockedOrCriticalIssues} blocked/urgent open item(s).`,
      report.workload.imbalanceSummary,
      atRiskProjects.length > 0
        ? `Projects needing attention: ${atRiskProjects.map((p) => `${p.key} (${p.healthScore}/100: ${p.riskDrivers.join(", ")})`).join("; ")}.`
        : "All tracked projects currently meet healthy delivery thresholds.",
    ];

    const weekKey = getIsoWeekKey(Date.now());
    const assistantResult = await this.aiClient.askProjectAssistant({
      question: [
        `Summarize weekly engineering analytics for ${report.scopeLabel} (${weekKey}, window ${input.range}).`,
        `Verified database metrics: ${report.kpis.completedLast7Days} completed vs ${report.kpis.createdLast7Days} created in the last 7 days;`,
        `${report.kpis.overdueIssues} overdue, ${report.kpis.blockedOrCriticalIssues} urgent/blocked,`,
        `health score ${report.kpis.overallHealthScore}/100.`,
        `Workload observation: ${report.workload.imbalanceSummary}`,
        "Explain the key risks, why health/backlog shifted, and recommend next actions.",
      ].join(" "),
      context: snapshot,
      mode: input.mode,
      requestId,
    });

    return {
      weekKey,
      scopeLabel: report.scopeLabel,
      range: input.range,
      generatedAt: new Date().toISOString(),
      metrics: {
        totalProjects: report.kpis.totalProjects,
        openIssues: report.kpis.openIssues,
        completedIssues: report.kpis.completedIssues,
        overdueIssues: report.kpis.overdueIssues,
        blockedOrCriticalIssues: report.kpis.blockedOrCriticalIssues,
        completionRate: report.kpis.completionRate,
        overallHealthScore: report.kpis.overallHealthScore,
        createdLast7Days: report.kpis.createdLast7Days,
        completedLast7Days: report.kpis.completedLast7Days,
        imbalanceDetected: report.workload.imbalanceDetected,
      },
      analyticsHighlights,
      narrative: assistantResult.response,
      method: assistantResult.method,
      telemetry: assistantResult.telemetry,
    };
  }
}
