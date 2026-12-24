import type { IssuePriority, IssueStatus } from "@devtrack/shared";

export type DashboardRange = "7d" | "30d" | "90d";

export interface DashboardKpis {
  totalProjects: number;
  activeProjects: number;
  openIssues: number;
  openIssuesDelta: number;
  inProgressIssues: number;
  completedIssues: number;
  completedDelta: number;
  completionDeltaLabel: string;
  overdueIssues: number;
  overdueDelta: number;
  overdueThresholdLabel: string;
}

export interface VelocityPoint {
  period: string;
  opened: number;
  completed: number;
  blocked: number;
}

export interface WorkloadPoint {
  engineer: string;
  inProgress: number;
  inReview: number;
  completed: number;
}

export interface ProjectProgressItem {
  id: string;
  key: string;
  name: string;
  health: "ON_TRACK" | "AT_RISK" | "COMPLETED";
  completedCount: number;
  totalCount: number;
  deadline: string;
  leadName: string;
}

export interface DeadlineItem {
  id: string;
  key: string;
  title: string;
  priority: IssuePriority;
  status: IssueStatus;
  assigneeName: string;
  dueLabel: string;
  isOverdue: boolean;
}

export interface ActivityItem {
  id: string;
  actorName: string;
  action: string;
  targetKey: string;
  timestamp: string;
}

export type HeatmapLevel = 0 | 1 | 2 | 3;

export interface ActivityHeatmapData {
  slots: readonly string[];
  days: readonly string[];
  levels: readonly (readonly HeatmapLevel[])[];
}

export interface TimeSplitItem {
  label: string;
  pct: number;
  tone: "violet" | "green" | "gray";
}

export interface DeliveryHealthData {
  throughputPct: number;
  riskIndex: number;
  warning: string;
}

export interface DistributionSlice {
  label: string;
  count: number;
}

export interface IssueDistributionData {
  byStatus: readonly DistributionSlice[];
  byPriority: readonly DistributionSlice[];
  note: string;
}

export interface InsightHighlightData {
  prefix: string;
  highlight: string;
  suffix: string;
  progressFilled: number;
  progressTotal: number;
}

export interface DashboardSnapshot {
  range: DashboardRange;
  kpis: DashboardKpis;
  velocity: readonly VelocityPoint[];
  workload: readonly WorkloadPoint[];
  projects: readonly ProjectProgressItem[];
  deadlines: readonly DeadlineItem[];
  recentActivity: readonly ActivityItem[];
  heatmap: ActivityHeatmapData;
  timeSplit: readonly TimeSplitItem[];
  forecast: string;
  deliveryHealth: DeliveryHealthData;
  distribution: IssueDistributionData;
  healthScore: number;
  insight: InsightHighlightData;
}
