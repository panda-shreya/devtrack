import type { Prisma, PrismaClient } from "@prisma/client";
import type {
  IssuePriority,
  IssueSeverity,
  IssueStatus,
  IssueType,
  WorkspaceRole,
} from "@devtrack/shared";
import { getPrismaClient } from "../../config/prisma.js";
import { NotFoundError, ValidationError } from "../../utils/errors.js";
import {
  assertPrismaWorkspaceMembership,
  isPrismaNotFoundError,
  isPrismaWorkspaceMember,
} from "../../utils/prisma-helpers.js";

export interface IssueLabelRecord {
  id: string;
  name: string;
  color: string;
}

export interface IssueActivityRecord {
  id: string;
  action: string;
  actorId: string;
  actorName: string;
  metadata: Record<string, unknown> | null;
  createdAt: Date;
}

export interface IssueRecord {
  id: string;
  workspaceId: string;
  projectId: string;
  projectKey: string;
  number: number;
  key: string;
  title: string;
  description: string;
  type: IssueType;
  status: IssueStatus;
  priority: IssuePriority;
  severity: IssueSeverity;
  aiCategory: string | null;
  position: number;
  reporterId: string;
  reporterName: string;
  assigneeId: string | null;
  assigneeName: string | null;
  labels: IssueLabelRecord[];
  dueDate: Date | null;
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ProjectScopeInfo {
  id: string;
  key: string;
  archivedAt: Date | null;
}

export interface CreateIssueInput {
  workspaceId: string;
  projectId: string;
  actorId: string;
  title: string;
  description: string;
  type: IssueType;
  status: IssueStatus;
  priority: IssuePriority;
  severity: IssueSeverity;
  aiCategory?: string | null | undefined;
  assigneeId?: string | null | undefined;
  dueDate?: Date | null | undefined;
  position: number;
  labels?: string[] | undefined;
}

export interface UpdateIssueInput {
  title?: string | undefined;
  description?: string | undefined;
  type?: IssueType | undefined;
  status?: IssueStatus | undefined;
  priority?: IssuePriority | undefined;
  severity?: IssueSeverity | undefined;
  aiCategory?: string | null | undefined;
  assigneeId?: string | null | undefined;
  dueDate?: Date | null | undefined;
  position?: number | undefined;
  labels?: string[] | undefined;
}

export interface ListIssuesFilters {
  workspaceId: string;
  page: number;
  limit: number;
  projectId?: string | undefined;
  status?: IssueStatus | undefined;
  priority?: IssuePriority | undefined;
  severity?: IssueSeverity | undefined;
  type?: IssueType | undefined;
  assigneeId?: string | undefined;
  label?: string | undefined;
  search?: string | undefined;
  includeArchived: boolean;
  sortBy: "createdAt" | "updatedAt" | "priority" | "dueDate" | "position" | "number";
  sortOrder: "asc" | "desc";
}

export interface PaginatedIssuesResult {
  items: IssueRecord[];
  total: number;
}

export interface IssueRepository {
  assertWorkspaceAccess(workspaceId: string, actorId: string): Promise<WorkspaceRole>;
  isWorkspaceMember(workspaceId: string, userId: string): Promise<boolean>;
  findProjectScope(workspaceId: string, projectId: string): Promise<ProjectScopeInfo | null>;
  list(filters: ListIssuesFilters): Promise<PaginatedIssuesResult>;
  findById(workspaceId: string, issueId: string): Promise<IssueRecord | null>;
  findByKey(workspaceId: string, key: string): Promise<IssueRecord | null>;
  create(input: CreateIssueInput): Promise<IssueRecord>;
  update(
    workspaceId: string,
    issueId: string,
    actorId: string,
    input: UpdateIssueInput,
    previousIssue: IssueRecord,
  ): Promise<IssueRecord>;
  archive(workspaceId: string, issueId: string, actorId: string): Promise<IssueRecord>;
  restore(workspaceId: string, issueId: string, actorId: string): Promise<IssueRecord>;
  listActivities(workspaceId: string, issueId: string): Promise<IssueActivityRecord[]>;
  listLabels(workspaceId: string): Promise<IssueLabelRecord[]>;
}

const issueSelect = {
  id: true,
  workspaceId: true,
  projectId: true,
  project: {
    select: { key: true },
  },
  number: true,
  key: true,
  title: true,
  description: true,
  type: true,
  status: true,
  priority: true,
  severity: true,
  aiCategory: true,
  position: true,
  reporterId: true,
  reporter: {
    select: { name: true },
  },
  assigneeId: true,
  assignee: {
    select: { name: true },
  },
  labels: {
    select: {
      label: {
        select: {
          id: true,
          name: true,
          color: true,
        },
      },
    },
  },
  dueDate: true,
  archivedAt: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.IssueSelect;

type PrismaIssueRow = Prisma.IssueGetPayload<{ select: typeof issueSelect }>;

function mapIssueRow(row: PrismaIssueRow): IssueRecord {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    projectId: row.projectId,
    projectKey: row.project.key,
    number: row.number,
    key: row.key,
    title: row.title,
    description: row.description,
    type: row.type,
    status: row.status,
    priority: row.priority,
    severity: row.severity,
    aiCategory: row.aiCategory,
    position: row.position,
    reporterId: row.reporterId,
    reporterName: row.reporter.name,
    assigneeId: row.assigneeId,
    assigneeName: row.assignee?.name ?? null,
    labels: row.labels.map((entry) => entry.label),
    dueDate: row.dueDate,
    archivedAt: row.archivedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

async function syncIssueLabelsInTx(
  tx: Prisma.TransactionClient,
  workspaceId: string,
  issueId: string,
  labelNames: readonly string[],
): Promise<void> {
  await tx.issueLabelOnIssue.deleteMany({
    where: { workspaceId, issueId },
  });

  if (labelNames.length === 0) return;

  for (const name of labelNames) {
    const label = await tx.issueLabel.upsert({
      where: { workspaceId_name: { workspaceId, name } },
      create: { workspaceId, name },
      update: {},
      select: { id: true },
    });

    await tx.issueLabelOnIssue.create({
      data: {
        workspaceId,
        issueId,
        labelId: label.id,
      },
    });
  }
}

export class PrismaIssueRepository implements IssueRepository {
  constructor(private readonly resolvePrisma: () => PrismaClient = getPrismaClient) {}

  private get prisma(): PrismaClient {
    return this.resolvePrisma();
  }

  async assertWorkspaceAccess(workspaceId: string, actorId: string): Promise<WorkspaceRole> {
    return assertPrismaWorkspaceMembership(this.prisma, workspaceId, actorId);
  }

  async isWorkspaceMember(workspaceId: string, userId: string): Promise<boolean> {
    return isPrismaWorkspaceMember(this.prisma, workspaceId, userId);
  }

  async findProjectScope(workspaceId: string, projectId: string): Promise<ProjectScopeInfo | null> {
    return this.prisma.project.findUnique({
      where: {
        id_workspaceId: {
          id: projectId,
          workspaceId,
        },
      },
      select: {
        id: true,
        key: true,
        archivedAt: true,
      },
    });
  }

  async list(filters: ListIssuesFilters): Promise<PaginatedIssuesResult> {
    const where: Prisma.IssueWhereInput = {
      workspaceId: filters.workspaceId,
      ...(filters.includeArchived ? {} : { archivedAt: null }),
      ...(filters.projectId ? { projectId: filters.projectId } : {}),
      ...(filters.status ? { status: filters.status } : {}),
      ...(filters.priority ? { priority: filters.priority } : {}),
      ...(filters.severity ? { severity: filters.severity } : {}),
      ...(filters.type ? { type: filters.type } : {}),
      ...(filters.assigneeId ? { assigneeId: filters.assigneeId } : {}),
      ...(filters.label
        ? {
            labels: {
              some: {
                label: { name: filters.label },
              },
            },
          }
        : {}),
      ...(filters.search
        ? {
            OR: [
              { title: { contains: filters.search, mode: "insensitive" } },
              { key: { contains: filters.search, mode: "insensitive" } },
              { description: { contains: filters.search, mode: "insensitive" } },
            ],
          }
        : {}),
    };

    const skip = (filters.page - 1) * filters.limit;

    const [rows, total] = await Promise.all([
      this.prisma.issue.findMany({
        where,
        select: issueSelect,
        orderBy: { [filters.sortBy]: filters.sortOrder },
        skip,
        take: filters.limit,
      }),
      this.prisma.issue.count({ where }),
    ]);

    return {
      items: rows.map(mapIssueRow),
      total,
    };
  }

  async findById(workspaceId: string, issueId: string): Promise<IssueRecord | null> {
    const row = await this.prisma.issue.findUnique({
      where: {
        id_workspaceId: {
          id: issueId,
          workspaceId,
        },
      },
      select: issueSelect,
    });
    return row ? mapIssueRow(row) : null;
  }

  async findByKey(workspaceId: string, key: string): Promise<IssueRecord | null> {
    const row = await this.prisma.issue.findUnique({
      where: {
        workspaceId_key: {
          workspaceId,
          key: key.toUpperCase(),
        },
      },
      select: issueSelect,
    });
    return row ? mapIssueRow(row) : null;
  }

  async create(input: CreateIssueInput): Promise<IssueRecord> {
    return this.prisma.$transaction(async (tx) => {
      const existingProject = await tx.project.findUnique({
        where: {
          id_workspaceId: {
            id: input.projectId,
            workspaceId: input.workspaceId,
          },
        },
        select: { id: true, key: true, archivedAt: true },
      });

      if (!existingProject) {
        throw new NotFoundError("Project was not found in this workspace");
      }

      if (existingProject.archivedAt !== null) {
        throw new ValidationError("Cannot create issues in an archived project", [
          { field: "projectId", message: "Target project is archived" },
        ]);
      }

      const bumpedProject = await tx.project.update({
        where: {
          id_workspaceId: {
            id: input.projectId,
            workspaceId: input.workspaceId,
          },
        },
        data: {
          issueSequence: { increment: 1 },
        },
        select: {
          key: true,
          issueSequence: true,
        },
      });

      const issueNumber = bumpedProject.issueSequence;
      const issueKey = `${bumpedProject.key}-${issueNumber}`;

      const created = await tx.issue.create({
        data: {
          workspaceId: input.workspaceId,
          projectId: input.projectId,
          number: issueNumber,
          key: issueKey,
          title: input.title,
          description: input.description,
          type: input.type,
          status: input.status,
          priority: input.priority,
          severity: input.severity,
          ...(input.aiCategory !== undefined ? { aiCategory: input.aiCategory } : {}),
          position: input.position,
          reporterId: input.actorId,
          ...(input.assigneeId !== undefined ? { assigneeId: input.assigneeId } : {}),
          ...(input.dueDate !== undefined ? { dueDate: input.dueDate } : {}),
        },
        select: { id: true },
      });

      if (input.labels && input.labels.length > 0) {
        await syncIssueLabelsInTx(tx, input.workspaceId, created.id, input.labels);
      }

      await tx.activity.create({
        data: {
          workspaceId: input.workspaceId,
          projectId: input.projectId,
          issueId: created.id,
          actorId: input.actorId,
          action: "ISSUE_CREATED",
          metadata: {
            key: issueKey,
            title: input.title,
            status: input.status,
          },
        },
      });

      const full = await tx.issue.findUniqueOrThrow({
        where: { id: created.id },
        select: issueSelect,
      });

      if (input.assigneeId && input.assigneeId !== input.actorId) {
        await tx.notification.create({
          data: {
            workspaceId: input.workspaceId,
            userId: input.assigneeId,
            type: "ISSUE_ASSIGNED",
            title: `Assigned to ${issueKey}`,
            body: `${full.reporter.name} assigned you to "${input.title}".`,
            linkUrl: `/issues/${issueKey}`,
          },
        });
      }

      return mapIssueRow(full);
    });
  }

  async update(
    workspaceId: string,
    issueId: string,
    actorId: string,
    input: UpdateIssueInput,
    previousIssue: IssueRecord,
  ): Promise<IssueRecord> {
    const data: Prisma.IssueUpdateInput = {
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.type !== undefined ? { type: input.type } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.priority !== undefined ? { priority: input.priority } : {}),
      ...(input.severity !== undefined ? { severity: input.severity } : {}),
      ...(input.aiCategory !== undefined ? { aiCategory: input.aiCategory } : {}),
      ...(input.dueDate !== undefined ? { dueDate: input.dueDate } : {}),
      ...(input.position !== undefined ? { position: input.position } : {}),
      ...(input.assigneeId !== undefined
        ? input.assigneeId === null
          ? { assignee: { disconnect: true } }
          : { assignee: { connect: { id: input.assigneeId } } }
        : {}),
    };

    try {
      return await this.prisma.$transaction(async (tx) => {
        await tx.issue.update({
          where: {
            id_workspaceId: {
              id: issueId,
              workspaceId,
            },
          },
          data,
          select: { id: true },
        });

        if (input.labels !== undefined) {
          await syncIssueLabelsInTx(tx, workspaceId, issueId, input.labels);
        }

        const statusChanged = input.status !== undefined && input.status !== previousIssue.status;
        const priorityChanged =
          input.priority !== undefined && input.priority !== previousIssue.priority;

        await tx.activity.create({
          data: {
            workspaceId,
            projectId: previousIssue.projectId,
            issueId,
            actorId,
            action: statusChanged ? "ISSUE_STATUS_CHANGED" : "ISSUE_UPDATED",
            metadata: {
              key: previousIssue.key,
              updatedFields: Object.keys(input),
              ...(statusChanged
                ? { fromStatus: previousIssue.status, toStatus: input.status }
                : {}),
              ...(priorityChanged
                ? { fromPriority: previousIssue.priority, toPriority: input.priority }
                : {}),
            },
          },
        });

        const full = await tx.issue.findUniqueOrThrow({
          where: { id: issueId },
          select: issueSelect,
        });

        const assigneeChanged =
          input.assigneeId !== undefined &&
          input.assigneeId !== null &&
          input.assigneeId !== previousIssue.assigneeId;

        if (assigneeChanged && input.assigneeId && input.assigneeId !== actorId) {
          await tx.notification.create({
            data: {
              workspaceId,
              userId: input.assigneeId,
              type: "ISSUE_ASSIGNED",
              title: `Assigned to ${previousIssue.key}`,
              body: `You were assigned to "${full.title}".`,
              linkUrl: `/issues/${previousIssue.key}`,
            },
          });
        }

        if (statusChanged && input.status) {
          const recipientIds = new Set<string>();
          if (previousIssue.reporterId !== actorId) {
            recipientIds.add(previousIssue.reporterId);
          }
          if (full.assigneeId && full.assigneeId !== actorId) {
            recipientIds.add(full.assigneeId);
          }
          for (const recipientId of recipientIds) {
            await tx.notification.create({
              data: {
                workspaceId,
                userId: recipientId,
                type: "ISSUE_STATUS_CHANGED",
                title: `${previousIssue.key} moved to ${input.status}`,
                body: `"${full.title}" changed from ${previousIssue.status} to ${input.status}.`,
                linkUrl: `/issues/${previousIssue.key}`,
              },
            });
          }
        }

        return mapIssueRow(full);
      });
    } catch (error) {
      if (isPrismaNotFoundError(error)) {
        throw new NotFoundError("Issue was not found in this workspace");
      }
      throw error;
    }
  }

  async archive(workspaceId: string, issueId: string, actorId: string): Promise<IssueRecord> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const archived = await tx.issue.update({
          where: {
            id_workspaceId: {
              id: issueId,
              workspaceId,
            },
          },
          data: {
            archivedAt: new Date(),
          },
          select: issueSelect,
        });

        await tx.activity.create({
          data: {
            workspaceId,
            projectId: archived.projectId,
            issueId: archived.id,
            actorId,
            action: "ISSUE_ARCHIVED",
            metadata: {
              key: archived.key,
            },
          },
        });

        return mapIssueRow(archived);
      });
    } catch (error) {
      if (isPrismaNotFoundError(error)) {
        throw new NotFoundError("Issue was not found in this workspace");
      }
      throw error;
    }
  }

  async restore(workspaceId: string, issueId: string, actorId: string): Promise<IssueRecord> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const restored = await tx.issue.update({
          where: {
            id_workspaceId: {
              id: issueId,
              workspaceId,
            },
          },
          data: {
            archivedAt: null,
          },
          select: issueSelect,
        });

        await tx.activity.create({
          data: {
            workspaceId,
            projectId: restored.projectId,
            issueId: restored.id,
            actorId,
            action: "ISSUE_RESTORED",
            metadata: {
              key: restored.key,
            },
          },
        });

        return mapIssueRow(restored);
      });
    } catch (error) {
      if (isPrismaNotFoundError(error)) {
        throw new NotFoundError("Issue was not found in this workspace");
      }
      throw error;
    }
  }

  async listActivities(workspaceId: string, issueId: string): Promise<IssueActivityRecord[]> {
    const rows = await this.prisma.activity.findMany({
      where: { workspaceId, issueId },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: {
        id: true,
        action: true,
        actorId: true,
        actor: {
          select: { name: true },
        },
        metadata: true,
        createdAt: true,
      },
    });

    return rows.map((row) => ({
      id: row.id,
      action: row.action,
      actorId: row.actorId,
      actorName: row.actor.name,
      metadata:
        row.metadata && typeof row.metadata === "object" && !Array.isArray(row.metadata)
          ? (row.metadata as Record<string, unknown>)
          : null,
      createdAt: row.createdAt,
    }));
  }

  async listLabels(workspaceId: string): Promise<IssueLabelRecord[]> {
    return this.prisma.issueLabel.findMany({
      where: { workspaceId },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        color: true,
      },
    });
  }
}
