import type { Prisma, PrismaClient } from "@prisma/client";
import { getPrismaClient } from "../../config/prisma.js";
import type { ListWorkspaceActivitiesQuery } from "./validator.js";

export interface WorkspaceActivityRecord {
  id: string;
  workspaceId: string;
  projectId: string | null;
  issueId: string | null;
  issueKey: string | null;
  actorId: string;
  actorName: string;
  action: string;
  metadata: Record<string, unknown> | null;
  createdAt: Date;
}

export interface ActivityRepository {
  listByWorkspace(
    workspaceId: string,
    query: ListWorkspaceActivitiesQuery,
  ): Promise<{ activities: WorkspaceActivityRecord[]; total: number }>;
}

const activitySelect = {
  id: true,
  workspaceId: true,
  projectId: true,
  issueId: true,
  issue: {
    select: { key: true },
  },
  actorId: true,
  actor: {
    select: { name: true },
  },
  action: true,
  metadata: true,
  createdAt: true,
} satisfies Prisma.ActivitySelect;

type SelectedActivityRow = Prisma.ActivityGetPayload<{ select: typeof activitySelect }>;

function mapWorkspaceActivityRow(row: SelectedActivityRow): WorkspaceActivityRecord {
  const metadata =
    row.metadata && typeof row.metadata === "object" && !Array.isArray(row.metadata)
      ? (row.metadata as Record<string, unknown>)
      : null;

  const fallbackKey = metadata && typeof metadata.key === "string" ? metadata.key : null;

  return {
    id: row.id,
    workspaceId: row.workspaceId,
    projectId: row.projectId,
    issueId: row.issueId,
    issueKey: row.issue?.key ?? fallbackKey,
    actorId: row.actorId,
    actorName: row.actor.name,
    action: row.action,
    metadata,
    createdAt: row.createdAt,
  };
}

export class PrismaActivityRepository implements ActivityRepository {
  constructor(private readonly resolvePrisma: () => PrismaClient = getPrismaClient) {}

  private get prisma(): PrismaClient {
    return this.resolvePrisma();
  }

  async listByWorkspace(
    workspaceId: string,
    query: ListWorkspaceActivitiesQuery,
  ): Promise<{ activities: WorkspaceActivityRecord[]; total: number }> {
    const where: Prisma.ActivityWhereInput = {
      workspaceId,
      ...(query.projectId !== undefined ? { projectId: query.projectId } : {}),
    };

    const skip = (query.page - 1) * query.limit;

    const [total, rows] = await this.prisma.$transaction([
      this.prisma.activity.count({ where }),
      this.prisma.activity.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: query.limit,
        select: activitySelect,
      }),
    ]);

    return {
      activities: rows.map(mapWorkspaceActivityRow),
      total,
    };
  }
}
