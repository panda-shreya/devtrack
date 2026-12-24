import type { Prisma, PrismaClient } from "@prisma/client";
import type { DeploymentSource, DeploymentStatus } from "@devtrack/shared";
import { getPrismaClient } from "../../config/prisma.js";

export interface DeploymentEventRecord {
  id: string;
  workspaceId: string;
  projectId: string;
  projectKey: string;
  projectName: string;
  triggeredById: string | null;
  triggeredByName: string | null;
  environment: string;
  commitSha: string;
  versionTag: string | null;
  status: DeploymentStatus;
  deployedAt: Date;
  commitTimestamp: Date | null;
  recoveredAt: Date | null;
  source: DeploymentSource;
  createdAt: Date;
}

export interface DoraProjectScope {
  id: string;
  key: string;
  name: string;
  archivedAt: Date | null;
}

export interface CreateDeploymentInput {
  workspaceId: string;
  projectId: string;
  triggeredById: string | null;
  actorIdForActivity: string | null;
  environment: string;
  commitSha: string;
  versionTag?: string | null | undefined;
  status: DeploymentStatus;
  deployedAt: Date;
  commitTimestamp?: Date | null | undefined;
  recoveredAt?: Date | null | undefined;
  source: DeploymentSource;
}

export interface MarkDeploymentRecoveredInput {
  workspaceId: string;
  deploymentId: string;
  actorId: string;
  recoveredAt: Date;
}

export interface ListDeploymentsFilters {
  since: Date;
  projectId?: string | undefined;
  environment?: string | undefined;
}

export interface DoraRepository {
  findProjectScope(workspaceId: string, projectId: string): Promise<DoraProjectScope | null>;
  findProjectByKey(workspaceId: string, key: string): Promise<DoraProjectScope | null>;
  listDeployments(
    workspaceId: string,
    filters: ListDeploymentsFilters,
  ): Promise<DeploymentEventRecord[]>;
  createDeployment(input: CreateDeploymentInput): Promise<DeploymentEventRecord>;
  findDeploymentById(
    workspaceId: string,
    deploymentId: string,
  ): Promise<DeploymentEventRecord | null>;
  markRecovered(input: MarkDeploymentRecoveredInput): Promise<DeploymentEventRecord>;
}

const deploymentSelect = {
  id: true,
  workspaceId: true,
  projectId: true,
  project: {
    select: {
      key: true,
      name: true,
    },
  },
  triggeredById: true,
  triggeredBy: {
    select: {
      name: true,
    },
  },
  environment: true,
  commitSha: true,
  versionTag: true,
  status: true,
  deployedAt: true,
  commitTimestamp: true,
  recoveredAt: true,
  source: true,
  createdAt: true,
} satisfies Prisma.DeploymentEventSelect;

type SelectedDeploymentRow = Prisma.DeploymentEventGetPayload<{
  select: typeof deploymentSelect;
}>;

function mapDeploymentRow(row: SelectedDeploymentRow): DeploymentEventRecord {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    projectId: row.projectId,
    projectKey: row.project.key,
    projectName: row.project.name,
    triggeredById: row.triggeredById,
    triggeredByName: row.triggeredBy?.name ?? null,
    environment: row.environment,
    commitSha: row.commitSha,
    versionTag: row.versionTag,
    status: row.status,
    deployedAt: row.deployedAt,
    commitTimestamp: row.commitTimestamp,
    recoveredAt: row.recoveredAt,
    source: row.source,
    createdAt: row.createdAt,
  };
}

export class PrismaDoraRepository implements DoraRepository {
  constructor(private readonly resolvePrisma: () => PrismaClient = getPrismaClient) {}

  private get prisma(): PrismaClient {
    return this.resolvePrisma();
  }

  async findProjectScope(workspaceId: string, projectId: string): Promise<DoraProjectScope | null> {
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
        name: true,
        archivedAt: true,
      },
    });
  }

  async findProjectByKey(workspaceId: string, key: string): Promise<DoraProjectScope | null> {
    return this.prisma.project.findUnique({
      where: {
        workspaceId_key: {
          workspaceId,
          key: key.toUpperCase(),
        },
      },
      select: {
        id: true,
        key: true,
        name: true,
        archivedAt: true,
      },
    });
  }

  async listDeployments(
    workspaceId: string,
    filters: ListDeploymentsFilters,
  ): Promise<DeploymentEventRecord[]> {
    const rows = await this.prisma.deploymentEvent.findMany({
      where: {
        workspaceId,
        project: { archivedAt: null },
        deployedAt: { gte: filters.since },
        ...(filters.projectId ? { projectId: filters.projectId } : {}),
        ...(filters.environment ? { environment: filters.environment } : {}),
      },
      orderBy: [{ deployedAt: "asc" }],
      select: deploymentSelect,
    });

    return rows.map(mapDeploymentRow);
  }

  async createDeployment(input: CreateDeploymentInput): Promise<DeploymentEventRecord> {
    return this.prisma.$transaction(async (tx) => {
      const created = await tx.deploymentEvent.create({
        data: {
          workspaceId: input.workspaceId,
          projectId: input.projectId,
          triggeredById: input.triggeredById,
          environment: input.environment,
          commitSha: input.commitSha,
          versionTag: input.versionTag ?? null,
          status: input.status,
          deployedAt: input.deployedAt,
          commitTimestamp: input.commitTimestamp ?? null,
          recoveredAt: input.recoveredAt ?? null,
          source: input.source,
        },
        select: deploymentSelect,
      });

      if (input.actorIdForActivity) {
        await tx.activity.create({
          data: {
            workspaceId: input.workspaceId,
            projectId: input.projectId,
            actorId: input.actorIdForActivity,
            action: "DEPLOYMENT_RECORDED",
            metadata: {
              deploymentId: created.id,
              environment: created.environment,
              status: created.status,
              commitSha: created.commitSha,
              source: created.source,
            },
          },
        });
      }

      return mapDeploymentRow(created);
    });
  }

  async findDeploymentById(
    workspaceId: string,
    deploymentId: string,
  ): Promise<DeploymentEventRecord | null> {
    const row = await this.prisma.deploymentEvent.findFirst({
      where: {
        id: deploymentId,
        workspaceId,
      },
      select: deploymentSelect,
    });
    return row ? mapDeploymentRow(row) : null;
  }

  async markRecovered(input: MarkDeploymentRecoveredInput): Promise<DeploymentEventRecord> {
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.deploymentEvent.update({
        where: { id: input.deploymentId },
        data: { recoveredAt: input.recoveredAt },
        select: deploymentSelect,
      });

      await tx.activity.create({
        data: {
          workspaceId: input.workspaceId,
          projectId: updated.projectId,
          actorId: input.actorId,
          action: "DEPLOYMENT_RECOVERED",
          metadata: {
            deploymentId: updated.id,
            environment: updated.environment,
            commitSha: updated.commitSha,
            recoveredAt: input.recoveredAt.toISOString(),
          },
        },
      });

      return mapDeploymentRow(updated);
    });
  }
}
