import type { InvitationStatus, PrismaClient } from "@prisma/client";
import type { WorkspaceRole } from "@devtrack/shared";
import { getPrismaClient } from "../../config/prisma.js";
import { ConflictError, NotFoundError } from "../../utils/errors.js";
import { isPrismaNotFoundError, isPrismaUniqueError } from "../../utils/prisma-helpers.js";

export interface WorkspaceSummaryRecord {
  id: string;
  name: string;
  slug: string;
  role: WorkspaceRole;
  membersCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface WorkspaceMemberDetailRecord {
  id: string;
  workspaceId: string;
  userId: string;
  role: WorkspaceRole;
  createdAt: Date;
  updatedAt: Date;
  user: {
    id: string;
    name: string;
    email: string;
    avatarUrl: string | null;
  };
}

export interface InvitationPublicRecord {
  id: string;
  workspaceId: string;
  email: string;
  role: WorkspaceRole;
  status: InvitationStatus;
  invitedById: string;
  expiresAt: Date;
  acceptedAt: Date | null;
  createdAt: Date;
}

export interface InvitationLookupRecord extends InvitationPublicRecord {
  tokenHash: string;
}

export interface CreateWorkspaceInput {
  actorId: string;
  name: string;
  slug: string;
}

export interface UpdateWorkspaceInput {
  name?: string | undefined;
  slug?: string | undefined;
}

export interface CreateInvitationInput {
  workspaceId: string;
  email: string;
  role: WorkspaceRole;
  tokenHash: string;
  invitedById: string;
  expiresAt: Date;
}

export interface AcceptInvitationResult {
  workspace: WorkspaceSummaryRecord;
  member: WorkspaceMemberDetailRecord;
}

export interface WorkspaceRepository {
  listForUser(userId: string): Promise<WorkspaceSummaryRecord[]>;
  findForMember(workspaceId: string, userId: string): Promise<WorkspaceSummaryRecord | null>;
  existsBySlug(slug: string, excludeWorkspaceId?: string): Promise<boolean>;
  createWithAdmin(input: CreateWorkspaceInput): Promise<WorkspaceSummaryRecord>;
  updateWorkspace(
    workspaceId: string,
    actorId: string,
    input: UpdateWorkspaceInput,
  ): Promise<WorkspaceSummaryRecord>;
  listMembers(workspaceId: string): Promise<WorkspaceMemberDetailRecord[]>;
  findMemberById(
    workspaceId: string,
    memberId: string,
  ): Promise<WorkspaceMemberDetailRecord | null>;
  isEmailMember(workspaceId: string, email: string): Promise<boolean>;
  countAdmins(workspaceId: string): Promise<number>;
  updateMemberRole(
    workspaceId: string,
    memberId: string,
    role: WorkspaceRole,
    actorId: string,
  ): Promise<WorkspaceMemberDetailRecord>;
  removeMember(workspaceId: string, memberId: string, actorId: string): Promise<void>;
  listInvitations(workspaceId: string): Promise<InvitationPublicRecord[]>;
  hasPendingInvitation(workspaceId: string, email: string): Promise<boolean>;
  createInvitation(input: CreateInvitationInput): Promise<InvitationPublicRecord>;
  revokeInvitation(
    workspaceId: string,
    invitationId: string,
    actorId: string,
  ): Promise<InvitationPublicRecord>;
  findInvitationByTokenHash(tokenHash: string): Promise<InvitationLookupRecord | null>;
  findUserEmailById(userId: string): Promise<string | null>;
  acceptInvitation(
    invitationId: string,
    workspaceId: string,
    userId: string,
    role: WorkspaceRole,
  ): Promise<AcceptInvitationResult>;
}

const publicInvitationSelect = {
  id: true,
  workspaceId: true,
  email: true,
  role: true,
  status: true,
  invitedById: true,
  expiresAt: true,
  acceptedAt: true,
  createdAt: true,
} as const;

const memberSelect = {
  id: true,
  workspaceId: true,
  userId: true,
  role: true,
  createdAt: true,
  updatedAt: true,
  user: {
    select: {
      id: true,
      name: true,
      email: true,
      avatarUrl: true,
    },
  },
} as const;

export class PrismaWorkspaceRepository implements WorkspaceRepository {
  constructor(private readonly resolvePrisma: () => PrismaClient = getPrismaClient) {}

  private get prisma(): PrismaClient {
    return this.resolvePrisma();
  }

  async listForUser(userId: string): Promise<WorkspaceSummaryRecord[]> {
    const memberships = await this.prisma.workspaceMember.findMany({
      where: { userId },
      orderBy: { createdAt: "asc" },
      select: {
        role: true,
        workspace: {
          select: {
            id: true,
            name: true,
            slug: true,
            createdAt: true,
            updatedAt: true,
            _count: {
              select: { members: true },
            },
          },
        },
      },
    });

    return memberships.map((item) => ({
      id: item.workspace.id,
      name: item.workspace.name,
      slug: item.workspace.slug,
      role: item.role,
      membersCount: item.workspace._count.members,
      createdAt: item.workspace.createdAt,
      updatedAt: item.workspace.updatedAt,
    }));
  }

  async findForMember(workspaceId: string, userId: string): Promise<WorkspaceSummaryRecord | null> {
    const membership = await this.prisma.workspaceMember.findUnique({
      where: {
        workspaceId_userId: { workspaceId, userId },
      },
      select: {
        role: true,
        workspace: {
          select: {
            id: true,
            name: true,
            slug: true,
            createdAt: true,
            updatedAt: true,
            _count: {
              select: { members: true },
            },
          },
        },
      },
    });

    if (!membership) return null;

    return {
      id: membership.workspace.id,
      name: membership.workspace.name,
      slug: membership.workspace.slug,
      role: membership.role,
      membersCount: membership.workspace._count.members,
      createdAt: membership.workspace.createdAt,
      updatedAt: membership.workspace.updatedAt,
    };
  }

  async existsBySlug(slug: string, excludeWorkspaceId?: string): Promise<boolean> {
    const existing = await this.prisma.workspace.findUnique({
      where: { slug },
      select: { id: true },
    });
    if (!existing) return false;
    if (excludeWorkspaceId && existing.id === excludeWorkspaceId) return false;
    return true;
  }

  async createWithAdmin(input: CreateWorkspaceInput): Promise<WorkspaceSummaryRecord> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const workspace = await tx.workspace.create({
          data: {
            name: input.name,
            slug: input.slug,
          },
        });

        await tx.workspaceMember.create({
          data: {
            workspaceId: workspace.id,
            userId: input.actorId,
            role: "ADMIN",
          },
        });

        await tx.activity.create({
          data: {
            workspaceId: workspace.id,
            actorId: input.actorId,
            action: "WORKSPACE_CREATED",
            metadata: {
              name: workspace.name,
              slug: workspace.slug,
            },
          },
        });

        return {
          id: workspace.id,
          name: workspace.name,
          slug: workspace.slug,
          role: "ADMIN",
          membersCount: 1,
          createdAt: workspace.createdAt,
          updatedAt: workspace.updatedAt,
        };
      });
    } catch (error) {
      if (isPrismaUniqueError(error)) {
        throw new ConflictError(`Workspace slug '${input.slug}' is already taken`);
      }
      throw error;
    }
  }

  async updateWorkspace(
    workspaceId: string,
    actorId: string,
    input: UpdateWorkspaceInput,
  ): Promise<WorkspaceSummaryRecord> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const updated = await tx.workspace.update({
          where: { id: workspaceId },
          data: {
            ...(input.name !== undefined ? { name: input.name } : {}),
            ...(input.slug !== undefined ? { slug: input.slug } : {}),
          },
          select: {
            id: true,
            name: true,
            slug: true,
            createdAt: true,
            updatedAt: true,
            _count: {
              select: { members: true },
            },
          },
        });

        await tx.activity.create({
          data: {
            workspaceId,
            actorId,
            action: "WORKSPACE_UPDATED",
            metadata: {
              updatedFields: Object.keys(input),
            },
          },
        });

        const actorMember = await tx.workspaceMember.findUnique({
          where: { workspaceId_userId: { workspaceId, userId: actorId } },
          select: { role: true },
        });

        return {
          id: updated.id,
          name: updated.name,
          slug: updated.slug,
          role: actorMember?.role ?? "ADMIN",
          membersCount: updated._count.members,
          createdAt: updated.createdAt,
          updatedAt: updated.updatedAt,
        };
      });
    } catch (error) {
      if (isPrismaUniqueError(error)) {
        throw new ConflictError(`Workspace slug '${input.slug}' is already taken`);
      }
      if (isPrismaNotFoundError(error)) {
        throw new NotFoundError("Workspace was not found");
      }
      throw error;
    }
  }

  async listMembers(workspaceId: string): Promise<WorkspaceMemberDetailRecord[]> {
    return this.prisma.workspaceMember.findMany({
      where: { workspaceId },
      orderBy: [{ role: "asc" }, { createdAt: "asc" }],
      select: memberSelect,
    });
  }

  async findMemberById(
    workspaceId: string,
    memberId: string,
  ): Promise<WorkspaceMemberDetailRecord | null> {
    return this.prisma.workspaceMember.findFirst({
      where: { id: memberId, workspaceId },
      select: memberSelect,
    });
  }

  async isEmailMember(workspaceId: string, email: string): Promise<boolean> {
    const existing = await this.prisma.workspaceMember.findFirst({
      where: {
        workspaceId,
        user: { email },
      },
      select: { id: true },
    });
    return existing !== null;
  }

  async countAdmins(workspaceId: string): Promise<number> {
    return this.prisma.workspaceMember.count({
      where: { workspaceId, role: "ADMIN" },
    });
  }

  async updateMemberRole(
    workspaceId: string,
    memberId: string,
    role: WorkspaceRole,
    actorId: string,
  ): Promise<WorkspaceMemberDetailRecord> {
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.workspaceMember.update({
        where: {
          id_workspaceId: { id: memberId, workspaceId },
        },
        data: { role },
        select: memberSelect,
      });

      await tx.activity.create({
        data: {
          workspaceId,
          actorId,
          action: "WORKSPACE_MEMBER_ROLE_UPDATED",
          metadata: {
            targetUserId: updated.userId,
            role,
          },
        },
      });

      return updated;
    });
  }

  async removeMember(workspaceId: string, memberId: string, actorId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const deleted = await tx.workspaceMember.delete({
        where: {
          id_workspaceId: { id: memberId, workspaceId },
        },
        select: { userId: true },
      });

      await tx.activity.create({
        data: {
          workspaceId,
          actorId,
          action: "WORKSPACE_MEMBER_REMOVED",
          metadata: {
            removedUserId: deleted.userId,
          },
        },
      });
    });
  }

  async listInvitations(workspaceId: string): Promise<InvitationPublicRecord[]> {
    return this.prisma.invitation.findMany({
      where: { workspaceId },
      orderBy: { createdAt: "desc" },
      select: publicInvitationSelect,
    });
  }

  async hasPendingInvitation(workspaceId: string, email: string): Promise<boolean> {
    const existing = await this.prisma.invitation.findFirst({
      where: {
        workspaceId,
        email,
        status: "PENDING",
        expiresAt: { gt: new Date() },
      },
      select: { id: true },
    });
    return existing !== null;
  }

  async createInvitation(input: CreateInvitationInput): Promise<InvitationPublicRecord> {
    return this.prisma.$transaction(async (tx) => {
      const created = await tx.invitation.create({
        data: {
          workspaceId: input.workspaceId,
          email: input.email,
          role: input.role,
          tokenHash: input.tokenHash,
          invitedById: input.invitedById,
          expiresAt: input.expiresAt,
        },
        select: publicInvitationSelect,
      });

      await tx.activity.create({
        data: {
          workspaceId: input.workspaceId,
          actorId: input.invitedById,
          action: "WORKSPACE_INVITATION_SENT",
          metadata: {
            email: input.email,
            role: input.role,
          },
        },
      });

      const invitedUser = await tx.user.findUnique({
        where: { email: input.email },
        select: { id: true },
      });
      if (invitedUser && invitedUser.id !== input.invitedById) {
        const ws = await tx.workspace.findUnique({
          where: { id: input.workspaceId },
          select: { name: true },
        });
        const wsName = ws?.name ?? "a workspace";
        await tx.notification.create({
          data: {
            workspaceId: input.workspaceId,
            userId: invitedUser.id,
            type: "WORKSPACE_INVITATION",
            title: `Invitation to ${wsName}`,
            body: `You were invited to join ${wsName} as ${input.role}.`,
            linkUrl: "/settings",
          },
        });
      }

      return created;
    });
  }

  async revokeInvitation(
    workspaceId: string,
    invitationId: string,
    actorId: string,
  ): Promise<InvitationPublicRecord> {
    const existing = await this.prisma.invitation.findFirst({
      where: { id: invitationId, workspaceId },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundError("Invitation was not found in this workspace");
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.invitation.update({
        where: { id: invitationId },
        data: { status: "REVOKED" },
        select: publicInvitationSelect,
      });

      await tx.activity.create({
        data: {
          workspaceId,
          actorId,
          action: "WORKSPACE_INVITATION_REVOKED",
          metadata: { invitationId },
        },
      });

      return updated;
    });
  }

  async findInvitationByTokenHash(tokenHash: string): Promise<InvitationLookupRecord | null> {
    return this.prisma.invitation.findUnique({
      where: { tokenHash },
    });
  }

  async findUserEmailById(userId: string): Promise<string | null> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { email: true },
    });
    return user?.email ?? null;
  }

  async acceptInvitation(
    invitationId: string,
    workspaceId: string,
    userId: string,
    role: WorkspaceRole,
  ): Promise<AcceptInvitationResult> {
    return this.prisma.$transaction(async (tx) => {
      await tx.invitation.update({
        where: { id: invitationId },
        data: {
          status: "ACCEPTED",
          acceptedAt: new Date(),
        },
      });

      const member = await tx.workspaceMember.create({
        data: {
          workspaceId,
          userId,
          role,
        },
        select: memberSelect,
      });

      const workspace = await tx.workspace.findUniqueOrThrow({
        where: { id: workspaceId },
        select: {
          id: true,
          name: true,
          slug: true,
          createdAt: true,
          updatedAt: true,
          _count: {
            select: { members: true },
          },
        },
      });

      await tx.activity.create({
        data: {
          workspaceId,
          actorId: userId,
          action: "WORKSPACE_INVITATION_ACCEPTED",
          metadata: { role },
        },
      });

      return {
        workspace: {
          id: workspace.id,
          name: workspace.name,
          slug: workspace.slug,
          role: member.role,
          membersCount: workspace._count.members,
          createdAt: workspace.createdAt,
          updatedAt: workspace.updatedAt,
        },
        member,
      };
    });
  }
}
