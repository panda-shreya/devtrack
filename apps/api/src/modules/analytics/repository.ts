import type { PrismaClient } from "@prisma/client";
import type {
  IssuePriority,
  IssueSeverity,
  IssueStatus,
  IssueType,
  ProjectStatus,
} from "@devtrack/shared";
import { getPrismaClient } from "../../config/prisma.js";

export interface AnalyticsProjectRecord {
  id: string;
  key: string;
  name: string;
  status: ProjectStatus;
  deadline: Date | null;
  leadId: string | null;
  leadName: string | null;
  createdAt: Date;
}

export interface AnalyticsIssueRecord {
  id: string;
  projectId: string;
  projectKey: string;
  projectName: string;
  key: string;
  title: string;
  type: IssueType;
  status: IssueStatus;
  priority: IssuePriority;
  severity: IssueSeverity;
  assigneeId: string | null;
  assigneeName: string | null;
  labelNames: string[];
  dueDate: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface AnalyticsActivityRecord {
  id: string;
  projectId: string | null;
  issueId: string | null;
  action: string;
  metadata: Record<string, unknown> | null;
  createdAt: Date;
}

export interface AnalyticsDataset {
  projects: AnalyticsProjectRecord[];
  issues: AnalyticsIssueRecord[];
  activities: AnalyticsActivityRecord[];
}

export interface LoadAnalyticsDatasetOptions {
  projectId?: string | undefined;
  activitySince: Date;
}

export interface AnalyticsRepository {
  loadDataset(workspaceId: string, options: LoadAnalyticsDatasetOptions): Promise<AnalyticsDataset>;
}

export class PrismaAnalyticsRepository implements AnalyticsRepository {
  constructor(private readonly resolvePrisma: () => PrismaClient = getPrismaClient) {}

  private get prisma(): PrismaClient {
    return this.resolvePrisma();
  }

  async loadDataset(
    workspaceId: string,
    options: LoadAnalyticsDatasetOptions,
  ): Promise<AnalyticsDataset> {
    const [projectRows, issueRows, activityRows] = await Promise.all([
      this.prisma.project.findMany({
        where: {
          workspaceId,
          archivedAt: null,
          ...(options.projectId ? { id: options.projectId } : {}),
        },
        orderBy: [{ createdAt: "asc" }],
        select: {
          id: true,
          key: true,
          name: true,
          status: true,
          deadline: true,
          leadId: true,
          lead: { select: { name: true } },
          createdAt: true,
        },
      }),
      this.prisma.issue.findMany({
        where: {
          workspaceId,
          archivedAt: null,
          project: { archivedAt: null },
          ...(options.projectId ? { projectId: options.projectId } : {}),
        },
        orderBy: [{ createdAt: "asc" }],
        select: {
          id: true,
          projectId: true,
          project: { select: { key: true, name: true } },
          key: true,
          title: true,
          type: true,
          status: true,
          priority: true,
          severity: true,
          assigneeId: true,
          assignee: { select: { name: true } },
          labels: {
            select: {
              label: { select: { name: true } },
            },
          },
          dueDate: true,
          createdAt: true,
          updatedAt: true,
        },
      }),
      this.prisma.activity.findMany({
        where: {
          workspaceId,
          ...(options.projectId ? { projectId: options.projectId } : {}),
          createdAt: { gte: options.activitySince },
        },
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          projectId: true,
          issueId: true,
          action: true,
          metadata: true,
          createdAt: true,
        },
      }),
    ]);

    return {
      projects: projectRows.map((row) => ({
        id: row.id,
        key: row.key,
        name: row.name,
        status: row.status,
        deadline: row.deadline,
        leadId: row.leadId,
        leadName: row.lead?.name ?? null,
        createdAt: row.createdAt,
      })),
      issues: issueRows.map((row) => ({
        id: row.id,
        projectId: row.projectId,
        projectKey: row.project.key,
        projectName: row.project.name,
        key: row.key,
        title: row.title,
        type: row.type,
        status: row.status,
        priority: row.priority,
        severity: row.severity,
        assigneeId: row.assigneeId,
        assigneeName: row.assignee?.name ?? null,
        labelNames: row.labels.map((item) => item.label.name),
        dueDate: row.dueDate,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
      })),
      activities: activityRows.map((row) => ({
        id: row.id,
        projectId: row.projectId,
        issueId: row.issueId,
        action: row.action,
        metadata:
          row.metadata && typeof row.metadata === "object" && !Array.isArray(row.metadata)
            ? (row.metadata as Record<string, unknown>)
            : null,
        createdAt: row.createdAt,
      })),
    };
  }
}
