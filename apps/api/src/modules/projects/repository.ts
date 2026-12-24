import type { Prisma, PrismaClient } from "@prisma/client";
import type {
  IssuePriority,
  IssueStatus,
  ProjectRole,
  ProjectStatus,
  WorkspaceRole,
} from "@devtrack/shared";
import { getPrismaClient } from "../../config/prisma.js";
import { ConflictError, NotFoundError } from "../../utils/errors.js";
import {
  assertPrismaWorkspaceMembership,
  isPrismaNotFoundError,
  isPrismaUniqueError,
  isPrismaWorkspaceMember,
} from "../../utils/prisma-helpers.js";

export interface ProjectRecord {
  id: string;
  workspaceId: string;
  name: string;
  key: string;
  description: string | null;
  status: ProjectStatus;
  deadline: Date | null;
  issueSequence: number;
  leadId: string | null;
  leadName: string | null;
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  issueCount: number;
  memberCount: number;
}

export interface ProjectMemberRecord {
  id: string;
  projectId: string;
  workspaceId: string;
  workspaceMemberId: string;
  projectRole: ProjectRole;
  createdAt: Date;
  user: {
    id: string;
    name: string;
    email: string;
    avatarUrl: string | null;
    workspaceRole: WorkspaceRole;
  };
}

export interface ProjectStatsRecord {
  totalIssues: number;
  openIssues: number;
  completedIssues: number;
  overdueIssues: number;
  completionRate: number;
  byStatus: Record<IssueStatus, number>;
  byPriority: Record<IssuePriority, number>;
}

export interface ProjectOverviewRecord {
  project: ProjectRecord;
  stats: ProjectStatsRecord;
  members: ProjectMemberRecord[];
}

export interface CreateProjectInput {
  workspaceId: string;
  actorId: string;
  name: string;
  key: string;
  description?: string | null | undefined;
  status: ProjectStatus;
  deadline?: Date | null | undefined;
  leadId?: string | null | undefined;
}

export interface UpdateProjectInput {
  name?: string | undefined;
  description?: string | null | undefined;
  status?: ProjectStatus | undefined;
  deadline?: Date | null | undefined;
  leadId?: string | null | undefined;
}

export interface ListProjectsFilters {
  workspaceId: string;
  page: number;
  limit: number;
  status?: ProjectStatus | undefined;
  search?: string | undefined;
  includeArchived: boolean;
  sortBy: "createdAt" | "updatedAt" | "name" | "deadline";
  sortOrder: "asc" | "desc";
}

export interface PaginatedProjectsResult {
  items: ProjectRecord[];
  total: number;
}

export interface ProjectRepository {
  assertWorkspaceAccess(workspaceId: string, actorId: string): Promise<WorkspaceRole>;
  isWorkspaceMember(workspaceId: string, userId: string): Promise<boolean>;
  existsByKey(workspaceId: string, key: string): Promise<boolean>;
  list(filters: ListProjectsFilters): Promise<PaginatedProjectsResult>;
  findById(workspaceId: string, projectId: string): Promise<ProjectRecord | null>;
  create(input: CreateProjectInput): Promise<ProjectRecord>;
  update(
    workspaceId: string,
    projectId: string,
    actorId: string,
    input: UpdateProjectInput,
  ): Promise<ProjectRecord>;
  archive(workspaceId: string, projectId: string, actorId: string): Promise<ProjectRecord>;
  restore(workspaceId: string, projectId: string, actorId: string): Promise<ProjectRecord>;
  getOverview(workspaceId: string, projectId: string): Promise<ProjectOverviewRecord | null>;
  listMembers(workspaceId: string, projectId: string): Promise<ProjectMemberRecord[]>;
  workspaceMemberBelongs(workspaceId: string, workspaceMemberId: string): Promise<boolean>;
  addMember(
    workspaceId: string,
    projectId: string,
    workspaceMemberId: string,
    projectRole: ProjectRole,
    actorId: string,
  ): Promise<ProjectMemberRecord>;
  updateMemberRole(
    workspaceId: string,
    projectId: string,
    projectMemberId: string,
    projectRole: ProjectRole,
    actorId: string,
  ): Promise<ProjectMemberRecord>;
  removeMember(
    workspaceId: string,
    projectId: string,
    projectMemberId: string,
    actorId: string,
  ): Promise<void>;
}

const projectSelect = {
  id: true,
  workspaceId: true,
  name: true,
  key: true,
  description: true,
  status: true,
  deadline: true,
  issueSequence: true,
  leadId: true,
  lead: {
    select: { name: true },
  },
  archivedAt: true,
  createdAt: true,
  updatedAt: true,
  _count: {
    select: { issues: true, members: true },
  },
} satisfies Prisma.ProjectSelect;

const projectMemberSelect = {
  id: true,
  projectId: true,
  workspaceId: true,
  workspaceMemberId: true,
  projectRole: true,
  createdAt: true,
  workspaceMember: {
    select: {
      role: true,
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          avatarUrl: true,
        },
      },
    },
  },
} satisfies Prisma.ProjectMemberSelect;

type PrismaProjectWithCount = Prisma.ProjectGetPayload<{ select: typeof projectSelect }>;
type PrismaProjectMemberRow = Prisma.ProjectMemberGetPayload<{
  select: typeof projectMemberSelect;
}>;

function mapProjectRow(row: PrismaProjectWithCount): ProjectRecord {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    name: row.name,
    key: row.key,
    description: row.description,
    status: row.status,
    deadline: row.deadline,
    issueSequence: row.issueSequence,
    leadId: row.leadId,
    leadName: row.lead?.name ?? null,
    archivedAt: row.archivedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    issueCount: row._count.issues,
    memberCount: row._count.members,
  };
}

function mapProjectMemberRow(row: PrismaProjectMemberRow): ProjectMemberRecord {
  return {
    id: row.id,
    projectId: row.projectId,
    workspaceId: row.workspaceId,
    workspaceMemberId: row.workspaceMemberId,
    projectRole: row.projectRole,
    createdAt: row.createdAt,
    user: {
      id: row.workspaceMember.user.id,
      name: row.workspaceMember.user.name,
      email: row.workspaceMember.user.email,
      avatarUrl: row.workspaceMember.user.avatarUrl,
      workspaceRole: row.workspaceMember.role,
    },
  };
}

export function computeProjectStats(
  issues: ReadonlyArray<{ status: IssueStatus; priority: IssuePriority; dueDate: Date | null }>,
): ProjectStatsRecord {
  const now = Date.now();
  const byStatus: Record<IssueStatus, number> = {
    BACKLOG: 0,
    TODO: 0,
    IN_PROGRESS: 0,
    IN_REVIEW: 0,
    DONE: 0,
  };
  const byPriority: Record<IssuePriority, number> = {
    LOW: 0,
    MEDIUM: 0,
    HIGH: 0,
    URGENT: 0,
  };

  let overdueIssues = 0;

  for (const issue of issues) {
    byStatus[issue.status] += 1;
    byPriority[issue.priority] += 1;
    if (issue.status !== "DONE" && issue.dueDate !== null && issue.dueDate.getTime() < now) {
      overdueIssues += 1;
    }
  }

  const totalIssues = issues.length;
  const completedIssues = byStatus.DONE;
  const openIssues = totalIssues - completedIssues;
  const completionRate = totalIssues > 0 ? Math.round((completedIssues / totalIssues) * 100) : 0;

  return {
    totalIssues,
    openIssues,
    completedIssues,
    overdueIssues,
    completionRate,
    byStatus,
    byPriority,
  };
}

export class PrismaProjectRepository implements ProjectRepository {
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

  async existsByKey(workspaceId: string, key: string): Promise<boolean> {
    const existing = await this.prisma.project.findUnique({
      where: {
        workspaceId_key: {
          workspaceId,
          key,
        },
      },
      select: { id: true },
    });
    return existing !== null;
  }

  async list(filters: ListProjectsFilters): Promise<PaginatedProjectsResult> {
    const where: Prisma.ProjectWhereInput = {
      workspaceId: filters.workspaceId,
      ...(filters.includeArchived ? {} : { archivedAt: null }),
      ...(filters.status ? { status: filters.status } : {}),
      ...(filters.search
        ? {
            OR: [
              { name: { contains: filters.search, mode: "insensitive" } },
              { key: { contains: filters.search, mode: "insensitive" } },
              { description: { contains: filters.search, mode: "insensitive" } },
            ],
          }
        : {}),
    };

    const skip = (filters.page - 1) * filters.limit;

    const [rows, total] = await Promise.all([
      this.prisma.project.findMany({
        where,
        select: projectSelect,
        orderBy: { [filters.sortBy]: filters.sortOrder },
        skip,
        take: filters.limit,
      }),
      this.prisma.project.count({ where }),
    ]);

    return {
      items: rows.map(mapProjectRow),
      total,
    };
  }

  async findById(workspaceId: string, projectId: string): Promise<ProjectRecord | null> {
    const row = await this.prisma.project.findUnique({
      where: {
        id_workspaceId: {
          id: projectId,
          workspaceId,
        },
      },
      select: projectSelect,
    });

    return row ? mapProjectRow(row) : null;
  }

  async create(input: CreateProjectInput): Promise<ProjectRecord> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const created = await tx.project.create({
          data: {
            workspaceId: input.workspaceId,
            name: input.name,
            key: input.key,
            status: input.status,
            ...(input.description !== undefined ? { description: input.description } : {}),
            ...(input.deadline !== undefined ? { deadline: input.deadline } : {}),
            ...(input.leadId !== undefined ? { leadId: input.leadId } : {}),
          },
          select: projectSelect,
        });

        await tx.activity.create({
          data: {
            workspaceId: input.workspaceId,
            projectId: created.id,
            actorId: input.actorId,
            action: "PROJECT_CREATED",
            metadata: {
              key: created.key,
              name: created.name,
            },
          },
        });

        return mapProjectRow(created);
      });
    } catch (error) {
      if (isPrismaUniqueError(error)) {
        throw new ConflictError(`Project key '${input.key}' already exists in this workspace`);
      }
      throw error;
    }
  }

  async update(
    workspaceId: string,
    projectId: string,
    actorId: string,
    input: UpdateProjectInput,
  ): Promise<ProjectRecord> {
    const data: Prisma.ProjectUpdateInput = {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.status !== undefined
        ? {
            status: input.status,
            archivedAt: input.status === "ARCHIVED" ? new Date() : null,
          }
        : {}),
      ...(input.deadline !== undefined ? { deadline: input.deadline } : {}),
      ...(input.leadId !== undefined
        ? input.leadId === null
          ? { lead: { disconnect: true } }
          : { lead: { connect: { id: input.leadId } } }
        : {}),
    };

    try {
      return await this.prisma.$transaction(async (tx) => {
        const updated = await tx.project.update({
          where: {
            id_workspaceId: {
              id: projectId,
              workspaceId,
            },
          },
          data,
          select: projectSelect,
        });

        await tx.activity.create({
          data: {
            workspaceId,
            projectId: updated.id,
            actorId,
            action: "PROJECT_UPDATED",
            metadata: {
              updatedFields: Object.keys(input),
            },
          },
        });

        return mapProjectRow(updated);
      });
    } catch (error) {
      if (isPrismaNotFoundError(error)) {
        throw new NotFoundError("Project was not found in this workspace");
      }
      throw error;
    }
  }

  async archive(workspaceId: string, projectId: string, actorId: string): Promise<ProjectRecord> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const archived = await tx.project.update({
          where: {
            id_workspaceId: {
              id: projectId,
              workspaceId,
            },
          },
          data: {
            status: "ARCHIVED",
            archivedAt: new Date(),
          },
          select: projectSelect,
        });

        await tx.activity.create({
          data: {
            workspaceId,
            projectId: archived.id,
            actorId,
            action: "PROJECT_ARCHIVED",
            metadata: {
              key: archived.key,
            },
          },
        });

        return mapProjectRow(archived);
      });
    } catch (error) {
      if (isPrismaNotFoundError(error)) {
        throw new NotFoundError("Project was not found in this workspace");
      }
      throw error;
    }
  }

  async restore(workspaceId: string, projectId: string, actorId: string): Promise<ProjectRecord> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const restored = await tx.project.update({
          where: {
            id_workspaceId: {
              id: projectId,
              workspaceId,
            },
          },
          data: {
            status: "ACTIVE",
            archivedAt: null,
          },
          select: projectSelect,
        });

        await tx.activity.create({
          data: {
            workspaceId,
            projectId: restored.id,
            actorId,
            action: "PROJECT_RESTORED",
            metadata: {
              key: restored.key,
            },
          },
        });

        return mapProjectRow(restored);
      });
    } catch (error) {
      if (isPrismaNotFoundError(error)) {
        throw new NotFoundError("Project was not found in this workspace");
      }
      throw error;
    }
  }

  async getOverview(workspaceId: string, projectId: string): Promise<ProjectOverviewRecord | null> {
    const project = await this.findById(workspaceId, projectId);
    if (!project) return null;

    const now = new Date();
    const baseWhere: Prisma.IssueWhereInput = {
      workspaceId,
      projectId,
      archivedAt: null,
    };

    // Aggregate status, priority, and overdue counts in PostgreSQL (O(1) rows transferred vs O(N) issues)
    const [statusGroups, priorityGroups, overdueIssues, members] = await Promise.all([
      this.prisma.issue.groupBy({
        by: ["status"],
        where: baseWhere,
        _count: { _all: true },
      }),
      this.prisma.issue.groupBy({
        by: ["priority"],
        where: baseWhere,
        _count: { _all: true },
      }),
      this.prisma.issue.count({
        where: {
          ...baseWhere,
          status: { not: "DONE" },
          dueDate: { lt: now },
        },
      }),
      this.listMembers(workspaceId, projectId),
    ]);

    const byStatus: Record<IssueStatus, number> = {
      BACKLOG: 0,
      TODO: 0,
      IN_PROGRESS: 0,
      IN_REVIEW: 0,
      DONE: 0,
    };
    const byPriority: Record<IssuePriority, number> = {
      LOW: 0,
      MEDIUM: 0,
      HIGH: 0,
      URGENT: 0,
    };

    let totalIssues = 0;
    for (const row of statusGroups) {
      byStatus[row.status] = row._count._all;
      totalIssues += row._count._all;
    }
    for (const row of priorityGroups) {
      byPriority[row.priority] = row._count._all;
    }

    const completedIssues = byStatus.DONE;
    const openIssues = totalIssues - completedIssues;
    const completionRate = totalIssues > 0 ? Math.round((completedIssues / totalIssues) * 100) : 0;

    return {
      project,
      stats: {
        totalIssues,
        openIssues,
        completedIssues,
        overdueIssues,
        completionRate,
        byStatus,
        byPriority,
      },
      members,
    };
  }

  async listMembers(workspaceId: string, projectId: string): Promise<ProjectMemberRecord[]> {
    const rows = await this.prisma.projectMember.findMany({
      where: { workspaceId, projectId },
      orderBy: [{ projectRole: "asc" }, { createdAt: "asc" }],
      select: projectMemberSelect,
    });
    return rows.map(mapProjectMemberRow);
  }

  async workspaceMemberBelongs(workspaceId: string, workspaceMemberId: string): Promise<boolean> {
    const member = await this.prisma.workspaceMember.findUnique({
      where: {
        id_workspaceId: {
          id: workspaceMemberId,
          workspaceId,
        },
      },
      select: { id: true },
    });
    return member !== null;
  }

  async addMember(
    workspaceId: string,
    projectId: string,
    workspaceMemberId: string,
    projectRole: ProjectRole,
    actorId: string,
  ): Promise<ProjectMemberRecord> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const created = await tx.projectMember.create({
          data: {
            workspaceId,
            projectId,
            workspaceMemberId,
            projectRole,
          },
          select: projectMemberSelect,
        });

        await tx.activity.create({
          data: {
            workspaceId,
            projectId,
            actorId,
            action: "PROJECT_MEMBER_ADDED",
            metadata: {
              workspaceMemberId,
              projectRole,
            },
          },
        });

        return mapProjectMemberRow(created);
      });
    } catch (error) {
      if (isPrismaUniqueError(error)) {
        throw new ConflictError("Member is already assigned to this project");
      }
      throw error;
    }
  }

  async updateMemberRole(
    workspaceId: string,
    projectId: string,
    projectMemberId: string,
    projectRole: ProjectRole,
    actorId: string,
  ): Promise<ProjectMemberRecord> {
    const existing = await this.prisma.projectMember.findFirst({
      where: { id: projectMemberId, projectId, workspaceId },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundError("Project member was not found");
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.projectMember.update({
        where: { id: projectMemberId },
        data: { projectRole },
        select: projectMemberSelect,
      });

      await tx.activity.create({
        data: {
          workspaceId,
          projectId,
          actorId,
          action: "PROJECT_MEMBER_ROLE_UPDATED",
          metadata: {
            projectMemberId,
            projectRole,
          },
        },
      });

      return mapProjectMemberRow(updated);
    });
  }

  async removeMember(
    workspaceId: string,
    projectId: string,
    projectMemberId: string,
    actorId: string,
  ): Promise<void> {
    const existing = await this.prisma.projectMember.findFirst({
      where: { id: projectMemberId, projectId, workspaceId },
      select: { id: true, workspaceMemberId: true },
    });
    if (!existing) {
      throw new NotFoundError("Project member was not found");
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.projectMember.delete({
        where: { id: projectMemberId },
      });

      await tx.activity.create({
        data: {
          workspaceId,
          projectId,
          actorId,
          action: "PROJECT_MEMBER_REMOVED",
          metadata: {
            workspaceMemberId: existing.workspaceMemberId,
          },
        },
      });
    });
  }
}
