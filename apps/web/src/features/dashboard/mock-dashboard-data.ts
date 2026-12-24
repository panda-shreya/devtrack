import type { DashboardRange, DashboardSnapshot } from "./types";

/**
 * Isolated Week 1 prototype data for /dashboard.
 * Replaced in Week 2 (Day 14) and Week 5 (Day 32) by live PostgreSQL aggregations
 * served from GET /api/v1/workspaces/:workspaceId/analytics/overview.
 */

const SHARED_PROJECTS = [
  {
    id: "proj-dev",
    key: "DEV",
    name: "Platform Core",
    health: "ON_TRACK",
    completedCount: 34,
    totalCount: 46,
    deadline: "Dec 22",
    leadName: "Shrey Dev",
  },
  {
    id: "proj-api",
    key: "API",
    name: "Auth & RBAC Gateway",
    health: "AT_RISK",
    completedCount: 14,
    totalCount: 24,
    deadline: "Dec 16",
    leadName: "Ananya Rao",
  },
  {
    id: "proj-ui",
    key: "UI",
    name: "Insighta Design System",
    health: "COMPLETED",
    completedCount: 18,
    totalCount: 18,
    deadline: "Dec 08",
    leadName: "Maya Lin",
  },
  {
    id: "proj-ai",
    key: "AI",
    name: "Triage & Duplicate Engine",
    health: "ON_TRACK",
    completedCount: 9,
    totalCount: 16,
    deadline: "Jan 04",
    leadName: "Rahul Verma",
  },
] as const;

const SHARED_DEADLINES = [
  {
    id: "iss-104",
    key: "API-089",
    title: "Enforce refresh-token family revocation on concurrent replay",
    priority: "URGENT",
    status: "IN_PROGRESS",
    assigneeName: "Ananya Rao",
    dueLabel: "2d overdue",
    isOverdue: true,
  },
  {
    id: "iss-108",
    key: "DEV-104",
    title: "Add composite workspace FK constraints on ProjectMember",
    priority: "HIGH",
    status: "IN_REVIEW",
    assigneeName: "Shrey Dev",
    dueLabel: "1d overdue",
    isOverdue: true,
  },
  {
    id: "iss-112",
    key: "DEV-112",
    title: "Implement optimistic rollback for Kanban column drag",
    priority: "HIGH",
    status: "TODO",
    assigneeName: "Maya Lin",
    dueLabel: "Due today",
    isOverdue: false,
  },
  {
    id: "iss-119",
    key: "AI-023",
    title: "Validate FastAPI structured output schema for bug severity",
    priority: "MEDIUM",
    status: "IN_PROGRESS",
    assigneeName: "Rahul Verma",
    dueLabel: "In 3 days",
    isOverdue: false,
  },
] as const;

const SHARED_ACTIVITY = [
  {
    id: "act-1",
    actorName: "Ananya Rao",
    action: "moved to In Review",
    targetKey: "API-089",
    timestamp: "14m ago",
  },
  {
    id: "act-2",
    actorName: "Shrey Dev",
    action: "updated priority to High on",
    targetKey: "DEV-104",
    timestamp: "42m ago",
  },
  {
    id: "act-3",
    actorName: "Maya Lin",
    action: "completed design tokens for",
    targetKey: "DEV-108",
    timestamp: "2h ago",
  },
  {
    id: "act-4",
    actorName: "Rahul Verma",
    action: "commented on",
    targetKey: "AI-023",
    timestamp: "4h ago",
  },
] as const;

const HEATMAP_SLOTS = ["00h", "04h", "08h", "12h", "16h", "20h", "22h"] as const;
const HEATMAP_DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

const SNAPSHOTS: Record<DashboardRange, DashboardSnapshot> = {
  "7d": {
    range: "7d",
    kpis: {
      totalProjects: 4,
      activeProjects: 3,
      openIssues: 29,
      openIssuesDelta: 6,
      inProgressIssues: 9,
      completedIssues: 24,
      completedDelta: 18,
      completionDeltaLabel: "+18% vs prev 7d",
      overdueIssues: 2,
      overdueDelta: -4,
      overdueThresholdLabel: "past due date",
    },
    velocity: [
      { period: "Mon", opened: 5, completed: 3, blocked: 1 },
      { period: "Tue", opened: 4, completed: 5, blocked: 0 },
      { period: "Wed", opened: 6, completed: 4, blocked: 1 },
      { period: "Thu", opened: 3, completed: 7, blocked: 0 },
      { period: "Fri", opened: 4, completed: 6, blocked: 1 },
      { period: "Sat", opened: 2, completed: 4, blocked: 0 },
    ],
    workload: [
      { engineer: "ananya.rao", inProgress: 3, inReview: 2, completed: 7 },
      { engineer: "shrey.dev", inProgress: 2, inReview: 2, completed: 8 },
      { engineer: "maya.lin", inProgress: 2, inReview: 1, completed: 5 },
      { engineer: "rahul.v", inProgress: 2, inReview: 1, completed: 4 },
    ],
    projects: SHARED_PROJECTS,
    deadlines: SHARED_DEADLINES,
    recentActivity: SHARED_ACTIVITY,
    heatmap: {
      slots: HEATMAP_SLOTS,
      days: HEATMAP_DAYS,
      levels: [
        [0, 1, 0, 1, 0, 0, 0],
        [0, 0, 1, 1, 2, 1, 0],
        [1, 2, 3, 2, 3, 2, 0],
        [1, 3, 3, 3, 2, 3, 1],
        [0, 2, 2, 3, 3, 2, 1],
        [0, 1, 2, 1, 2, 1, 0],
        [0, 1, 0, 1, 1, 0, 0],
      ],
    },
    timeSplit: [
      { label: "Night", pct: 16, tone: "violet" },
      { label: "Daytime", pct: 66, tone: "green" },
      { label: "Evening", pct: 18, tone: "gray" },
    ],
    forecast:
      "Commit and review cadence peaks between 08h–16h UTC; PR review queues clear 22% faster before 14h.",
    deliveryHealth: {
      throughputPct: 84,
      riskIndex: 31,
      warning: "Auth Gateway review queue is carrying 2 overdue security items.",
    },
    distribution: {
      byStatus: [
        { label: "In Progress", count: 9 },
        { label: "To do", count: 10 },
        { label: "In Review", count: 5 },
        { label: "Backlog", count: 5 },
      ],
      byPriority: [
        { label: "High", count: 11 },
        { label: "Medium", count: 10 },
        { label: "Urgent", count: 3 },
        { label: "Low", count: 5 },
      ],
      note: "Active workload is concentrated in High/In Progress security and API hardening.",
    },
    healthScore: 78,
    insight: {
      prefix: "Velocity rose ",
      highlight: "18%",
      suffix: " in mid-week sprints with faster review turnaround.",
      progressFilled: 6,
      progressTotal: 14,
    },
  },
  "30d": {
    range: "30d",
    kpis: {
      totalProjects: 4,
      activeProjects: 3,
      openIssues: 29,
      openIssuesDelta: 6,
      inProgressIssues: 9,
      completedIssues: 75,
      completedDelta: 12,
      completionDeltaLabel: "+12% vs prev 30d",
      overdueIssues: 2,
      overdueDelta: -4,
      overdueThresholdLabel: "past due date",
    },
    velocity: [
      { period: "Nov 04", opened: 12, completed: 9, blocked: 2 },
      { period: "Nov 11", opened: 14, completed: 16, blocked: 2 },
      { period: "Nov 18", opened: 18, completed: 14, blocked: 1 },
      { period: "Nov 25", opened: 16, completed: 22, blocked: 3 },
      { period: "Dec 02", opened: 17, completed: 24, blocked: 1 },
      { period: "Dec 09", opened: 12, completed: 19, blocked: 1 },
    ],
    workload: [
      { engineer: "ananya.rao", inProgress: 4, inReview: 3, completed: 21 },
      { engineer: "shrey.dev", inProgress: 3, inReview: 2, completed: 24 },
      { engineer: "maya.lin", inProgress: 2, inReview: 2, completed: 17 },
      { engineer: "rahul.v", inProgress: 3, inReview: 1, completed: 13 },
    ],
    projects: SHARED_PROJECTS,
    deadlines: SHARED_DEADLINES,
    recentActivity: SHARED_ACTIVITY,
    heatmap: {
      slots: HEATMAP_SLOTS,
      days: HEATMAP_DAYS,
      levels: [
        [0, 1, 1, 0, 1, 0, 0],
        [0, 1, 2, 2, 1, 1, 0],
        [1, 2, 3, 3, 2, 2, 1],
        [1, 3, 3, 2, 3, 3, 1],
        [1, 2, 3, 3, 3, 2, 1],
        [0, 2, 1, 2, 2, 1, 0],
        [0, 0, 1, 1, 1, 0, 0],
      ],
    },
    timeSplit: [
      { label: "Night", pct: 18, tone: "violet" },
      { label: "Daytime", pct: 64, tone: "green" },
      { label: "Evening", pct: 18, tone: "gray" },
    ],
    forecast:
      "Based on current sprint trends, daytime delivery capacity may grow +6–9%, while evening review backlog continues declining.",
    deliveryHealth: {
      throughputPct: 82,
      riskIndex: 41,
      warning:
        "Review SLA is slipping on Auth Gateway; reassigning 1 reviewer stabilizes lead time.",
    },
    distribution: {
      byStatus: [
        { label: "In Progress", count: 9 },
        { label: "To do", count: 10 },
        { label: "In Review", count: 5 },
        { label: "Backlog", count: 5 },
      ],
      byPriority: [
        { label: "High", count: 10 },
        { label: "Medium", count: 11 },
        { label: "Urgent", count: 3 },
        { label: "Low", count: 5 },
      ],
      note: "Issue backlog is skewed toward active implementation and code review stages.",
    },
    healthScore: 64,
    insight: {
      prefix: "Improve ",
      highlight: "32%",
      suffix: " in sprint closure cadence across active engineering teams.",
      progressFilled: 5,
      progressTotal: 14,
    },
  },
  "90d": {
    range: "90d",
    kpis: {
      totalProjects: 6,
      activeProjects: 4,
      openIssues: 29,
      openIssuesDelta: -8,
      inProgressIssues: 9,
      completedIssues: 194,
      completedDelta: 26,
      completionDeltaLabel: "+26% QoQ velocity",
      overdueIssues: 2,
      overdueDelta: -11,
      overdueThresholdLabel: "past due date",
    },
    velocity: [
      { period: "Sep", opened: 48, completed: 42, blocked: 5 },
      { period: "Oct", opened: 62, completed: 58, blocked: 4 },
      { period: "Nov", opened: 71, completed: 74, blocked: 6 },
      { period: "Dec", opened: 31, completed: 40, blocked: 2 },
    ],
    workload: [
      { engineer: "ananya.rao", inProgress: 4, inReview: 3, completed: 54 },
      { engineer: "shrey.dev", inProgress: 3, inReview: 2, completed: 61 },
      { engineer: "maya.lin", inProgress: 2, inReview: 2, completed: 44 },
      { engineer: "rahul.v", inProgress: 3, inReview: 1, completed: 35 },
    ],
    projects: SHARED_PROJECTS,
    deadlines: SHARED_DEADLINES,
    recentActivity: SHARED_ACTIVITY,
    heatmap: {
      slots: HEATMAP_SLOTS,
      days: HEATMAP_DAYS,
      levels: [
        [0, 1, 1, 1, 0, 0, 0],
        [1, 1, 2, 2, 2, 1, 0],
        [1, 3, 3, 3, 3, 2, 1],
        [2, 3, 3, 3, 3, 3, 1],
        [1, 2, 3, 2, 3, 2, 1],
        [0, 2, 2, 2, 1, 1, 0],
        [0, 1, 1, 1, 1, 0, 0],
      ],
    },
    timeSplit: [
      { label: "Night", pct: 15, tone: "violet" },
      { label: "Daytime", pct: 69, tone: "green" },
      { label: "Evening", pct: 16, tone: "gray" },
    ],
    forecast:
      "Quarterly throughput shows steady net-negative backlog burn; maintaining current triage limits keeps Q1 rollover under 5%.",
    deliveryHealth: {
      throughputPct: 88,
      riskIndex: 28,
      warning: "Cross-workspace migration tests should complete before final Q4 release cut.",
    },
    distribution: {
      byStatus: [
        { label: "In Progress", count: 9 },
        { label: "To do", count: 10 },
        { label: "In Review", count: 5 },
        { label: "Backlog", count: 5 },
      ],
      byPriority: [
        { label: "High", count: 12 },
        { label: "Medium", count: 9 },
        { label: "Urgent", count: 3 },
        { label: "Low", count: 5 },
      ],
      note: "Quarterly issue mix shows healthy triage toward High-impact platform deliverables.",
    },
    healthScore: 81,
    insight: {
      prefix: "Sustained ",
      highlight: "26%",
      suffix: " quarterly throughput lift with reduced overdue carryover.",
      progressFilled: 9,
      progressTotal: 14,
    },
  },
};

export function getMockDashboardSnapshot(range: DashboardRange): DashboardSnapshot {
  return SNAPSHOTS[range];
}
