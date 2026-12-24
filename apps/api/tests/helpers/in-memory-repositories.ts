import { randomUUID } from "node:crypto";
import { API_ERROR_CODES, type ProjectRole, type WorkspaceRole } from "@devtrack/shared";
import type { WorkspaceMembershipResolver } from "../../src/middleware/rbac.js";
import { issueAccessToken } from "../../src/modules/auth/token-utils.js";
import type {
  ActivityRepository,
  WorkspaceActivityRecord,
} from "../../src/modules/activities/repository.js";
import type {
  AnalyticsDataset,
  AnalyticsRepository,
  LoadAnalyticsDatasetOptions,
} from "../../src/modules/analytics/repository.js";
import type {
  CreateDeploymentInput,
  DeploymentEventRecord,
  DoraProjectScope,
  DoraRepository,
  ListDeploymentsFilters,
  MarkDeploymentRecoveredInput,
} from "../../src/modules/dora/repository.js";
import type { ListWorkspaceActivitiesQuery } from "../../src/modules/activities/validator.js";
import type {
  AttachmentIssueScope,
  AttachmentRecord,
  AttachmentRepository,
  CreateAttachmentInput,
  DeleteAttachmentInput,
} from "../../src/modules/attachments/repository.js";
import type {
  AuthRepository,
  AuthUserWithSecret,
  CreateRefreshTokenInput,
  CreateUserInput,
  PublicUserRecord,
  RefreshTokenRecord,
} from "../../src/modules/auth/repository.js";
import type {
  CommentIssueScope,
  CommentRecord,
  CommentRepository,
  CreateCommentInput,
  DeleteCommentInput,
  UpdateCommentInput,
} from "../../src/modules/comments/repository.js";
import type { ListCommentsQuery } from "../../src/modules/comments/validator.js";
import type {
  CreateIssueInput,
  IssueActivityRecord,
  IssueLabelRecord,
  IssueRecord,
  IssueRepository,
  ListIssuesFilters,
  PaginatedIssuesResult,
  ProjectScopeInfo,
  UpdateIssueInput,
} from "../../src/modules/issues/repository.js";
import type {
  FindSimilarIssuesParams,
  IndexableIssueRecord,
  IssueEmbeddingRepository,
  SimilarIssueRow,
  UpsertIssueEmbeddingInput,
} from "../../src/modules/ai/embedding-repository.js";
import type {
  NotificationRecord,
  NotificationRepository,
} from "../../src/modules/notifications/repository.js";
import type { ListNotificationsQuery } from "../../src/modules/notifications/validator.js";
import {
  computeProjectStats,
  type CreateProjectInput,
  type ListProjectsFilters,
  type PaginatedProjectsResult,
  type ProjectMemberRecord,
  type ProjectOverviewRecord,
  type ProjectRecord,
  type ProjectRepository,
  type UpdateProjectInput,
} from "../../src/modules/projects/repository.js";
import type {
  AcceptInvitationResult,
  CreateInvitationInput,
  CreateWorkspaceInput,
  InvitationLookupRecord,
  InvitationPublicRecord,
  UpdateWorkspaceInput,
  WorkspaceMemberDetailRecord,
  WorkspaceRepository,
  WorkspaceSummaryRecord,
} from "../../src/modules/workspaces/repository.js";
import { ConflictError, ForbiddenError, NotFoundError } from "../../src/utils/errors.js";
import {
  createSignedLocalDownloadPath,
  type ObjectStorageProvider,
  type PutObjectParams,
  type SignedUrlParams,
} from "../../src/utils/object-storage.js";

export interface SeedActivity {
  id?: string;
  workspaceId: string;
  projectId: string | null;
  issueId: string | null;
  actorId: string;
  action: string;
  metadata: Record<string, unknown>;
  createdAt?: Date;
}

export function bearerFor(userId: string): string {
  const token = issueAccessToken({
    userId,
    email: `${userId}@devtrack.io`,
    name: "Test User",
  });
  return `Bearer ${token}`;
}

export class InMemoryDevTrackStore {
  public readonly users = new Map<string, AuthUserWithSecret>();
  public readonly refreshTokens = new Map<string, RefreshTokenRecord>();
  public readonly workspaces = new Set<string>();
  public readonly workspaceMembers = new Map<string, Map<string, WorkspaceRole>>();
  public readonly workspaceMemberIds = new Map<string, string>(); // `${workspaceId}:${userId}` -> id
  public readonly projectMembers = new Map<
    string,
    {
      id: string;
      projectId: string;
      workspaceId: string;
      workspaceMemberId: string;
      projectRole: ProjectRole;
      createdAt: Date;
    }
  >();
  public readonly projects = new Map<string, ProjectRecord>();
  public readonly issues = new Map<string, IssueRecord>();
  public readonly issueLabels = new Map<string, Map<string, IssueLabelRecord>>();
  public readonly comments = new Map<string, CommentRecord>();
  public readonly attachments = new Map<string, AttachmentRecord>();
  public readonly notifications = new Map<string, NotificationRecord>();
  public readonly issueEmbeddings = new Map<string, UpsertIssueEmbeddingInput>();
  public readonly deploymentEvents = new Map<string, DeploymentEventRecord>();
  public readonly activities: SeedActivity[] = [];

  getOrCreateWorkspaceMemberId(workspaceId: string, userId: string): string {
    const key = `${workspaceId}:${userId}`;
    let id = this.workspaceMemberIds.get(key);
    if (!id) {
      id = randomUUID();
      this.workspaceMemberIds.set(key, id);
    }
    return id;
  }

  seedWorkspace(
    workspaceId: string,
    members: string[] | Array<{ userId: string; role: WorkspaceRole }>,
  ): void {
    this.workspaces.add(workspaceId);
    const roleMap = new Map<string, WorkspaceRole>();
    for (const member of members) {
      if (typeof member === "string") {
        roleMap.set(member, "ADMIN");
        this.getOrCreateWorkspaceMemberId(workspaceId, member);
      } else {
        roleMap.set(member.userId, member.role);
        this.getOrCreateWorkspaceMemberId(workspaceId, member.userId);
      }
    }
    this.workspaceMembers.set(workspaceId, roleMap);
  }

  assertWorkspaceAccess(workspaceId: string, actorId: string): WorkspaceRole {
    if (!this.workspaces.has(workspaceId)) {
      throw new NotFoundError("Workspace was not found");
    }
    const role = this.workspaceMembers.get(workspaceId)?.get(actorId);
    if (!role) {
      throw new ForbiddenError(
        "You are not a member of this workspace",
        API_ERROR_CODES.FORBIDDEN_NOT_WORKSPACE_MEMBER,
      );
    }
    return role;
  }

  isWorkspaceMember(workspaceId: string, userId: string): boolean {
    return this.workspaceMembers.get(workspaceId)?.has(userId) ?? false;
  }
}

export class InMemoryWorkspaceMembershipResolver implements WorkspaceMembershipResolver {
  constructor(private readonly store: InMemoryDevTrackStore) {}

  async verifyMembership(workspaceId: string, userId: string): Promise<WorkspaceRole> {
    return this.store.assertWorkspaceAccess(workspaceId, userId);
  }
}

export class InMemoryWorkspaceRepository implements WorkspaceRepository {
  private readonly workspaceMeta = new Map<
    string,
    { id: string; name: string; slug: string; createdAt: Date; updatedAt: Date }
  >();
  private readonly invitations = new Map<string, InvitationLookupRecord>();

  constructor(private readonly store: InMemoryDevTrackStore) {}

  private getMemberId(workspaceId: string, userId: string): string {
    return this.store.getOrCreateWorkspaceMemberId(workspaceId, userId);
  }

  async listForUser(userId: string): Promise<WorkspaceSummaryRecord[]> {
    const result: WorkspaceSummaryRecord[] = [];
    for (const [workspaceId, roleMap] of this.store.workspaceMembers.entries()) {
      const role = roleMap.get(userId);
      if (!role) continue;
      const meta = this.workspaceMeta.get(workspaceId) ?? {
        id: workspaceId,
        name: "Workspace",
        slug: workspaceId.slice(0, 8),
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      result.push({
        id: meta.id,
        name: meta.name,
        slug: meta.slug,
        role,
        membersCount: roleMap.size,
        createdAt: meta.createdAt,
        updatedAt: meta.updatedAt,
      });
    }
    return result;
  }

  async findForMember(workspaceId: string, userId: string): Promise<WorkspaceSummaryRecord | null> {
    const roleMap = this.store.workspaceMembers.get(workspaceId);
    const role = roleMap?.get(userId);
    const meta = this.workspaceMeta.get(workspaceId);
    if (!roleMap || !role || !meta) return null;
    return {
      ...meta,
      role,
      membersCount: roleMap.size,
    };
  }

  async existsBySlug(slug: string, excludeWorkspaceId?: string): Promise<boolean> {
    for (const meta of this.workspaceMeta.values()) {
      if (meta.slug === slug && meta.id !== excludeWorkspaceId) return true;
    }
    return false;
  }

  async createWithAdmin(input: CreateWorkspaceInput): Promise<WorkspaceSummaryRecord> {
    if (await this.existsBySlug(input.slug)) {
      throw new ConflictError(`Workspace slug '${input.slug}' is already taken`);
    }
    const id = randomUUID();
    const now = new Date();
    this.workspaceMeta.set(id, {
      id,
      name: input.name,
      slug: input.slug,
      createdAt: now,
      updatedAt: now,
    });
    this.store.seedWorkspace(id, [{ userId: input.actorId, role: "ADMIN" }]);
    this.getMemberId(id, input.actorId);
    return {
      id,
      name: input.name,
      slug: input.slug,
      role: "ADMIN",
      membersCount: 1,
      createdAt: now,
      updatedAt: now,
    };
  }

  async updateWorkspace(
    workspaceId: string,
    actorId: string,
    input: UpdateWorkspaceInput,
  ): Promise<WorkspaceSummaryRecord> {
    const meta = this.workspaceMeta.get(workspaceId);
    const roleMap = this.store.workspaceMembers.get(workspaceId);
    if (!meta || !roleMap) {
      throw new NotFoundError("Workspace was not found");
    }
    if (input.slug && (await this.existsBySlug(input.slug, workspaceId))) {
      throw new ConflictError(`Workspace slug '${input.slug}' is already taken`);
    }
    const updated = {
      ...meta,
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.slug !== undefined ? { slug: input.slug } : {}),
      updatedAt: new Date(),
    };
    this.workspaceMeta.set(workspaceId, updated);
    this.store.activities.push({
      workspaceId,
      projectId: null,
      issueId: null,
      actorId,
      action: "WORKSPACE_UPDATED",
      metadata: { updatedFields: Object.keys(input) },
    });
    return {
      ...updated,
      role: roleMap.get(actorId) ?? "ADMIN",
      membersCount: roleMap.size,
    };
  }

  async listMembers(workspaceId: string): Promise<WorkspaceMemberDetailRecord[]> {
    const roleMap = this.store.workspaceMembers.get(workspaceId);
    if (!roleMap) return [];
    const list: WorkspaceMemberDetailRecord[] = [];
    for (const [userId, role] of roleMap.entries()) {
      const user = this.store.users.get(userId);
      list.push({
        id: this.getMemberId(workspaceId, userId),
        workspaceId,
        userId,
        role,
        createdAt: new Date(),
        updatedAt: new Date(),
        user: {
          id: userId,
          name: user?.name ?? "Member",
          email: user?.email ?? `${userId}@devtrack.io`,
          avatarUrl: user?.avatarUrl ?? null,
        },
      });
    }
    return list;
  }

  async findMemberById(
    workspaceId: string,
    memberId: string,
  ): Promise<WorkspaceMemberDetailRecord | null> {
    const members = await this.listMembers(workspaceId);
    return members.find((m) => m.id === memberId) ?? null;
  }

  async isEmailMember(workspaceId: string, email: string): Promise<boolean> {
    const members = await this.listMembers(workspaceId);
    return members.some((m) => m.user.email.toLowerCase() === email.toLowerCase());
  }

  async countAdmins(workspaceId: string): Promise<number> {
    const roleMap = this.store.workspaceMembers.get(workspaceId);
    if (!roleMap) return 0;
    let count = 0;
    for (const role of roleMap.values()) {
      if (role === "ADMIN") count += 1;
    }
    return count;
  }

  async updateMemberRole(
    workspaceId: string,
    memberId: string,
    role: WorkspaceRole,
    actorId: string,
  ): Promise<WorkspaceMemberDetailRecord> {
    const target = await this.findMemberById(workspaceId, memberId);
    const roleMap = this.store.workspaceMembers.get(workspaceId);
    if (!target || !roleMap) {
      throw new NotFoundError("Workspace member was not found");
    }
    roleMap.set(target.userId, role);
    this.store.activities.push({
      workspaceId,
      projectId: null,
      issueId: null,
      actorId,
      action: "WORKSPACE_MEMBER_ROLE_UPDATED",
      metadata: { targetUserId: target.userId, role },
    });
    return { ...target, role, updatedAt: new Date() };
  }

  async removeMember(workspaceId: string, memberId: string, actorId: string): Promise<void> {
    const target = await this.findMemberById(workspaceId, memberId);
    const roleMap = this.store.workspaceMembers.get(workspaceId);
    if (!target || !roleMap) {
      throw new NotFoundError("Workspace member was not found");
    }
    roleMap.delete(target.userId);
    this.store.workspaceMemberIds.delete(`${workspaceId}:${target.userId}`);
    this.store.activities.push({
      workspaceId,
      projectId: null,
      issueId: null,
      actorId,
      action: "WORKSPACE_MEMBER_REMOVED",
      metadata: { removedUserId: target.userId },
    });
  }

  async listInvitations(workspaceId: string): Promise<InvitationPublicRecord[]> {
    return Array.from(this.invitations.values())
      .filter((inv) => inv.workspaceId === workspaceId)
      .map(({ tokenHash: _hash, ...pub }) => pub);
  }

  async hasPendingInvitation(workspaceId: string, email: string): Promise<boolean> {
    const now = Date.now();
    for (const inv of this.invitations.values()) {
      if (
        inv.workspaceId === workspaceId &&
        inv.email.toLowerCase() === email.toLowerCase() &&
        inv.status === "PENDING" &&
        inv.expiresAt.getTime() > now
      ) {
        return true;
      }
    }
    return false;
  }

  async createInvitation(input: CreateInvitationInput): Promise<InvitationPublicRecord> {
    const record: InvitationLookupRecord = {
      id: randomUUID(),
      workspaceId: input.workspaceId,
      email: input.email,
      role: input.role,
      status: "PENDING",
      invitedById: input.invitedById,
      expiresAt: input.expiresAt,
      acceptedAt: null,
      createdAt: new Date(),
      tokenHash: input.tokenHash,
    };
    this.invitations.set(record.id, record);
    this.store.activities.push({
      workspaceId: input.workspaceId,
      projectId: null,
      issueId: null,
      actorId: input.invitedById,
      action: "WORKSPACE_INVITATION_SENT",
      metadata: { email: input.email, role: input.role },
    });

    for (const user of this.store.users.values()) {
      if (user.email === input.email && user.id !== input.invitedById) {
        const wsName = this.workspaceMeta.get(input.workspaceId)?.name ?? "Workspace";
        const notifId = randomUUID();
        this.store.notifications.set(notifId, {
          id: notifId,
          workspaceId: input.workspaceId,
          userId: user.id,
          type: "WORKSPACE_INVITATION",
          title: `Invitation to ${wsName}`,
          body: `You were invited to join ${wsName} as ${input.role}.`,
          linkUrl: "/settings",
          isRead: false,
          readAt: null,
          createdAt: new Date(),
        });
      }
    }

    const { tokenHash: _hash, ...pub } = record;
    return pub;
  }

  async revokeInvitation(
    workspaceId: string,
    invitationId: string,
    actorId: string,
  ): Promise<InvitationPublicRecord> {
    const inv = this.invitations.get(invitationId);
    if (!inv || inv.workspaceId !== workspaceId) {
      throw new NotFoundError("Invitation was not found in this workspace");
    }
    const updated: InvitationLookupRecord = { ...inv, status: "REVOKED" };
    this.invitations.set(invitationId, updated);
    this.store.activities.push({
      workspaceId,
      projectId: null,
      issueId: null,
      actorId,
      action: "WORKSPACE_INVITATION_REVOKED",
      metadata: { invitationId },
    });
    const { tokenHash: _hash, ...pub } = updated;
    return pub;
  }

  async findInvitationByTokenHash(tokenHash: string): Promise<InvitationLookupRecord | null> {
    for (const inv of this.invitations.values()) {
      if (inv.tokenHash === tokenHash) return inv;
    }
    return null;
  }

  async findUserEmailById(userId: string): Promise<string | null> {
    return this.store.users.get(userId)?.email ?? null;
  }

  async acceptInvitation(
    invitationId: string,
    workspaceId: string,
    userId: string,
    role: WorkspaceRole,
  ): Promise<AcceptInvitationResult> {
    const inv = this.invitations.get(invitationId);
    const roleMap = this.store.workspaceMembers.get(workspaceId);
    const meta = this.workspaceMeta.get(workspaceId);
    if (!inv || !roleMap || !meta) {
      throw new NotFoundError("Invitation or workspace not found");
    }
    this.invitations.set(invitationId, {
      ...inv,
      status: "ACCEPTED",
      acceptedAt: new Date(),
    });
    roleMap.set(userId, role);
    const memberId = this.getMemberId(workspaceId, userId);
    const user = this.store.users.get(userId);

    return {
      workspace: {
        ...meta,
        role,
        membersCount: roleMap.size,
      },
      member: {
        id: memberId,
        workspaceId,
        userId,
        role,
        createdAt: new Date(),
        updatedAt: new Date(),
        user: {
          id: userId,
          name: user?.name ?? "Member",
          email: user?.email ?? `${userId}@devtrack.io`,
          avatarUrl: user?.avatarUrl ?? null,
        },
      },
    };
  }
}

export class InMemoryAuthRepository implements AuthRepository {
  constructor(private readonly store: InMemoryDevTrackStore) {}

  async findUserByEmail(email: string): Promise<AuthUserWithSecret | null> {
    for (const user of this.store.users.values()) {
      if (user.email === email) {
        return user;
      }
    }
    return null;
  }

  async findPublicUserById(userId: string): Promise<PublicUserRecord | null> {
    const user = this.store.users.get(userId);
    if (!user) return null;
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      avatarUrl: user.avatarUrl,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }

  async createUser(input: CreateUserInput): Promise<PublicUserRecord> {
    if (await this.findUserByEmail(input.email)) {
      throw new ConflictError("An account with this email already exists");
    }

    const now = new Date();
    const record: AuthUserWithSecret = {
      id: randomUUID(),
      email: input.email,
      name: input.name,
      passwordHash: input.passwordHash,
      avatarUrl: null,
      createdAt: now,
      updatedAt: now,
    };
    this.store.users.set(record.id, record);

    return {
      id: record.id,
      email: record.email,
      name: record.name,
      avatarUrl: record.avatarUrl,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    };
  }

  async createRefreshToken(input: CreateRefreshTokenInput): Promise<RefreshTokenRecord> {
    const record: RefreshTokenRecord = {
      id: randomUUID(),
      userId: input.userId,
      tokenHash: input.tokenHash,
      familyId: input.familyId,
      expiresAt: input.expiresAt,
      revokedAt: null,
      userAgent: input.userAgent ?? null,
      ipAddress: input.ipAddress ?? null,
      createdAt: new Date(),
    };
    this.store.refreshTokens.set(record.id, record);
    return record;
  }

  async findRefreshTokenByHash(tokenHash: string): Promise<RefreshTokenRecord | null> {
    for (const token of this.store.refreshTokens.values()) {
      if (token.tokenHash === tokenHash) {
        return token;
      }
    }
    return null;
  }

  async rotateRefreshToken(
    previousTokenId: string,
    replacement: CreateRefreshTokenInput,
  ): Promise<RefreshTokenRecord> {
    const existing = this.store.refreshTokens.get(previousTokenId);
    if (existing) {
      this.store.refreshTokens.set(previousTokenId, {
        ...existing,
        revokedAt: new Date(),
      });
    }
    return this.createRefreshToken(replacement);
  }

  async revokeRefreshTokenFamily(familyId: string): Promise<void> {
    const now = new Date();
    for (const [id, token] of this.store.refreshTokens.entries()) {
      if (token.familyId === familyId && token.revokedAt === null) {
        this.store.refreshTokens.set(id, { ...token, revokedAt: now });
      }
    }
  }

  async revokeAllUserRefreshTokens(userId: string): Promise<void> {
    const now = new Date();
    for (const [id, token] of this.store.refreshTokens.entries()) {
      if (token.userId === userId && token.revokedAt === null) {
        this.store.refreshTokens.set(id, { ...token, revokedAt: now });
      }
    }
  }
}

export class InMemoryProjectRepository implements ProjectRepository {
  constructor(private readonly store: InMemoryDevTrackStore) {}

  private enrichProject(project: ProjectRecord): ProjectRecord {
    const leadName = project.leadId ? (this.store.users.get(project.leadId)?.name ?? null) : null;
    const issueCount = Array.from(this.store.issues.values()).filter(
      (issue) => issue.projectId === project.id,
    ).length;
    const memberCount = Array.from(this.store.projectMembers.values()).filter(
      (pm) => pm.projectId === project.id && pm.workspaceId === project.workspaceId,
    ).length;

    return {
      ...project,
      leadName,
      issueCount,
      memberCount,
    };
  }

  async assertWorkspaceAccess(workspaceId: string, actorId: string): Promise<WorkspaceRole> {
    return this.store.assertWorkspaceAccess(workspaceId, actorId);
  }

  async isWorkspaceMember(workspaceId: string, userId: string): Promise<boolean> {
    return this.store.isWorkspaceMember(workspaceId, userId);
  }

  async existsByKey(workspaceId: string, key: string): Promise<boolean> {
    for (const project of this.store.projects.values()) {
      if (project.workspaceId === workspaceId && project.key === key) {
        return true;
      }
    }
    return false;
  }

  async list(filters: ListProjectsFilters): Promise<PaginatedProjectsResult> {
    const searchLower = filters.search?.toLowerCase();
    const matched = Array.from(this.store.projects.values())
      .filter((project) => {
        if (project.workspaceId !== filters.workspaceId) return false;
        if (!filters.includeArchived && project.archivedAt !== null) return false;
        if (filters.status && project.status !== filters.status) return false;
        if (searchLower) {
          const hay = `${project.name} ${project.key} ${project.description ?? ""}`.toLowerCase();
          if (!hay.includes(searchLower)) return false;
        }
        return true;
      })
      .map((project) => this.enrichProject(project));

    matched.sort((a, b) => {
      const dir = filters.sortOrder === "asc" ? 1 : -1;
      if (filters.sortBy === "name") {
        return a.name.localeCompare(b.name) * dir;
      }
      const aTime = (a[filters.sortBy] ?? new Date(0)).getTime();
      const bTime = (b[filters.sortBy] ?? new Date(0)).getTime();
      return (aTime - bTime) * dir;
    });

    const start = (filters.page - 1) * filters.limit;
    return {
      items: matched.slice(start, start + filters.limit),
      total: matched.length,
    };
  }

  async findById(workspaceId: string, projectId: string): Promise<ProjectRecord | null> {
    const project = this.store.projects.get(projectId);
    if (!project || project.workspaceId !== workspaceId) {
      return null;
    }
    return this.enrichProject(project);
  }

  async create(input: CreateProjectInput): Promise<ProjectRecord> {
    if (await this.existsByKey(input.workspaceId, input.key)) {
      throw new ConflictError(`Project key '${input.key}' already exists in this workspace`);
    }

    const now = new Date();
    const record: ProjectRecord = {
      id: randomUUID(),
      workspaceId: input.workspaceId,
      name: input.name,
      key: input.key,
      description: input.description ?? null,
      status: input.status,
      deadline: input.deadline ?? null,
      issueSequence: 0,
      leadId: input.leadId ?? null,
      leadName: input.leadId ? (this.store.users.get(input.leadId)?.name ?? null) : null,
      archivedAt: input.status === "ARCHIVED" ? now : null,
      createdAt: now,
      updatedAt: now,
      issueCount: 0,
      memberCount: 0,
    };

    this.store.projects.set(record.id, record);
    this.store.activities.push({
      workspaceId: input.workspaceId,
      projectId: record.id,
      issueId: null,
      actorId: input.actorId,
      action: "PROJECT_CREATED",
      metadata: { key: record.key, name: record.name },
    });

    return record;
  }

  async update(
    workspaceId: string,
    projectId: string,
    actorId: string,
    input: UpdateProjectInput,
  ): Promise<ProjectRecord> {
    const existing = this.store.projects.get(projectId);
    if (!existing || existing.workspaceId !== workspaceId) {
      throw new NotFoundError("Project was not found in this workspace");
    }

    const now = new Date();
    const updated: ProjectRecord = {
      ...existing,
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.status !== undefined
        ? {
            status: input.status,
            archivedAt: input.status === "ARCHIVED" ? now : null,
          }
        : {}),
      ...(input.deadline !== undefined ? { deadline: input.deadline } : {}),
      ...(input.leadId !== undefined ? { leadId: input.leadId } : {}),
      updatedAt: now,
    };

    this.store.projects.set(projectId, updated);
    this.store.activities.push({
      workspaceId,
      projectId,
      issueId: null,
      actorId,
      action: "PROJECT_UPDATED",
      metadata: { updatedFields: Object.keys(input) },
    });

    return (await this.findById(workspaceId, projectId)) as ProjectRecord;
  }

  async archive(workspaceId: string, projectId: string, actorId: string): Promise<ProjectRecord> {
    const existing = this.store.projects.get(projectId);
    if (!existing || existing.workspaceId !== workspaceId) {
      throw new NotFoundError("Project was not found in this workspace");
    }

    const now = new Date();
    const archived: ProjectRecord = {
      ...existing,
      status: "ARCHIVED",
      archivedAt: now,
      updatedAt: now,
    };

    this.store.projects.set(projectId, archived);
    this.store.activities.push({
      workspaceId,
      projectId,
      issueId: null,
      actorId,
      action: "PROJECT_ARCHIVED",
      metadata: { key: archived.key },
    });

    return (await this.findById(workspaceId, projectId)) as ProjectRecord;
  }

  async restore(workspaceId: string, projectId: string, actorId: string): Promise<ProjectRecord> {
    const existing = this.store.projects.get(projectId);
    if (!existing || existing.workspaceId !== workspaceId) {
      throw new NotFoundError("Project was not found in this workspace");
    }

    const restored: ProjectRecord = {
      ...existing,
      status: "ACTIVE",
      archivedAt: null,
      updatedAt: new Date(),
    };

    this.store.projects.set(projectId, restored);
    this.store.activities.push({
      workspaceId,
      projectId,
      issueId: null,
      actorId,
      action: "PROJECT_RESTORED",
      metadata: { key: restored.key },
    });

    return (await this.findById(workspaceId, projectId)) as ProjectRecord;
  }

  async getOverview(workspaceId: string, projectId: string): Promise<ProjectOverviewRecord | null> {
    const project = await this.findById(workspaceId, projectId);
    if (!project) return null;

    const projectIssues = Array.from(this.store.issues.values()).filter(
      (i) => i.workspaceId === workspaceId && i.projectId === projectId && i.archivedAt === null,
    );
    const members = await this.listMembers(workspaceId, projectId);

    return {
      project,
      stats: computeProjectStats(projectIssues),
      members,
    };
  }

  async listMembers(workspaceId: string, projectId: string): Promise<ProjectMemberRecord[]> {
    const roleMap = this.store.workspaceMembers.get(workspaceId);
    const entries = Array.from(this.store.projectMembers.values()).filter(
      (pm) => pm.workspaceId === workspaceId && pm.projectId === projectId,
    );

    const results: ProjectMemberRecord[] = [];
    for (const pm of entries) {
      let matchedUserId: string | null = null;
      for (const [key, id] of this.store.workspaceMemberIds.entries()) {
        if (id === pm.workspaceMemberId && key.startsWith(`${workspaceId}:`)) {
          matchedUserId = key.split(":")[1] ?? null;
          break;
        }
      }
      if (!matchedUserId) continue;
      const user = this.store.users.get(matchedUserId);
      const wsRole = roleMap?.get(matchedUserId) ?? "DEVELOPER";
      results.push({
        id: pm.id,
        projectId: pm.projectId,
        workspaceId: pm.workspaceId,
        workspaceMemberId: pm.workspaceMemberId,
        projectRole: pm.projectRole,
        createdAt: pm.createdAt,
        user: {
          id: matchedUserId,
          name: user?.name ?? "Member",
          email: user?.email ?? `${matchedUserId}@devtrack.io`,
          avatarUrl: user?.avatarUrl ?? null,
          workspaceRole: wsRole,
        },
      });
    }
    return results;
  }

  async workspaceMemberBelongs(workspaceId: string, workspaceMemberId: string): Promise<boolean> {
    for (const [key, id] of this.store.workspaceMemberIds.entries()) {
      if (id === workspaceMemberId && key.startsWith(`${workspaceId}:`)) {
        return true;
      }
    }
    return false;
  }

  async addMember(
    workspaceId: string,
    projectId: string,
    workspaceMemberId: string,
    projectRole: ProjectRole,
    actorId: string,
  ): Promise<ProjectMemberRecord> {
    for (const pm of this.store.projectMembers.values()) {
      if (pm.projectId === projectId && pm.workspaceMemberId === workspaceMemberId) {
        throw new ConflictError("Member is already assigned to this project");
      }
    }

    const id = randomUUID();
    this.store.projectMembers.set(id, {
      id,
      projectId,
      workspaceId,
      workspaceMemberId,
      projectRole,
      createdAt: new Date(),
    });
    this.store.activities.push({
      workspaceId,
      projectId,
      issueId: null,
      actorId,
      action: "PROJECT_MEMBER_ADDED",
      metadata: { workspaceMemberId, projectRole },
    });

    const list = await this.listMembers(workspaceId, projectId);
    const created = list.find((m) => m.id === id);
    if (!created) {
      throw new NotFoundError("Project member could not be loaded");
    }
    return created;
  }

  async updateMemberRole(
    workspaceId: string,
    projectId: string,
    projectMemberId: string,
    projectRole: ProjectRole,
    actorId: string,
  ): Promise<ProjectMemberRecord> {
    const existing = this.store.projectMembers.get(projectMemberId);
    if (!existing || existing.projectId !== projectId || existing.workspaceId !== workspaceId) {
      throw new NotFoundError("Project member was not found");
    }

    this.store.projectMembers.set(projectMemberId, {
      ...existing,
      projectRole,
    });
    this.store.activities.push({
      workspaceId,
      projectId,
      issueId: null,
      actorId,
      action: "PROJECT_MEMBER_ROLE_UPDATED",
      metadata: { projectMemberId, projectRole },
    });

    const list = await this.listMembers(workspaceId, projectId);
    return list.find((m) => m.id === projectMemberId) as ProjectMemberRecord;
  }

  async removeMember(
    workspaceId: string,
    projectId: string,
    projectMemberId: string,
    actorId: string,
  ): Promise<void> {
    const existing = this.store.projectMembers.get(projectMemberId);
    if (!existing || existing.projectId !== projectId || existing.workspaceId !== workspaceId) {
      throw new NotFoundError("Project member was not found");
    }

    this.store.projectMembers.delete(projectMemberId);
    this.store.activities.push({
      workspaceId,
      projectId,
      issueId: null,
      actorId,
      action: "PROJECT_MEMBER_REMOVED",
      metadata: { workspaceMemberId: existing.workspaceMemberId },
    });
  }
}

export class InMemoryIssueRepository implements IssueRepository {
  constructor(private readonly store: InMemoryDevTrackStore) {}

  private syncLabels(workspaceId: string, labelNames: readonly string[]): IssueLabelRecord[] {
    let wsLabels = this.store.issueLabels.get(workspaceId);
    if (!wsLabels) {
      wsLabels = new Map<string, IssueLabelRecord>();
      this.store.issueLabels.set(workspaceId, wsLabels);
    }

    const result: IssueLabelRecord[] = [];
    for (const name of labelNames) {
      let existing = wsLabels.get(name);
      if (!existing) {
        existing = { id: randomUUID(), name, color: "#71717a" };
        wsLabels.set(name, existing);
      }
      result.push(existing);
    }
    return result;
  }

  private enrichIssue(issue: IssueRecord): IssueRecord {
    const reporterName = this.store.users.get(issue.reporterId)?.name ?? "Member";
    const assigneeName = issue.assigneeId
      ? (this.store.users.get(issue.assigneeId)?.name ?? "Member")
      : null;
    return {
      ...issue,
      reporterName,
      assigneeName,
    };
  }

  async assertWorkspaceAccess(workspaceId: string, actorId: string): Promise<WorkspaceRole> {
    return this.store.assertWorkspaceAccess(workspaceId, actorId);
  }

  async isWorkspaceMember(workspaceId: string, userId: string): Promise<boolean> {
    return this.store.isWorkspaceMember(workspaceId, userId);
  }

  async findProjectScope(workspaceId: string, projectId: string): Promise<ProjectScopeInfo | null> {
    const project = this.store.projects.get(projectId);
    if (!project || project.workspaceId !== workspaceId) {
      return null;
    }
    return {
      id: project.id,
      key: project.key,
      archivedAt: project.archivedAt,
    };
  }

  async list(filters: ListIssuesFilters): Promise<PaginatedIssuesResult> {
    const searchLower = filters.search?.toLowerCase();
    const matched = Array.from(this.store.issues.values())
      .filter((issue) => {
        if (issue.workspaceId !== filters.workspaceId) return false;
        if (!filters.includeArchived && issue.archivedAt !== null) return false;
        if (filters.projectId && issue.projectId !== filters.projectId) return false;
        if (filters.status && issue.status !== filters.status) return false;
        if (filters.priority && issue.priority !== filters.priority) return false;
        if (filters.severity && issue.severity !== filters.severity) return false;
        if (filters.type && issue.type !== filters.type) return false;
        if (filters.assigneeId && issue.assigneeId !== filters.assigneeId) return false;
        if (filters.label && !issue.labels.some((lbl) => lbl.name === filters.label)) {
          return false;
        }
        if (searchLower) {
          const hay = `${issue.title} ${issue.key} ${issue.description}`.toLowerCase();
          if (!hay.includes(searchLower)) return false;
        }
        return true;
      })
      .map((issue) => this.enrichIssue(issue));

    matched.sort((a, b) => {
      const dir = filters.sortOrder === "asc" ? 1 : -1;
      if (filters.sortBy === "number" || filters.sortBy === "position") {
        return (a[filters.sortBy] - b[filters.sortBy]) * dir;
      }
      if (filters.sortBy === "priority") {
        return a.priority.localeCompare(b.priority) * dir;
      }
      const aTime = (a[filters.sortBy] ?? new Date(0)).getTime();
      const bTime = (b[filters.sortBy] ?? new Date(0)).getTime();
      return (aTime - bTime) * dir;
    });

    const start = (filters.page - 1) * filters.limit;
    return {
      items: matched.slice(start, start + filters.limit),
      total: matched.length,
    };
  }

  async findById(workspaceId: string, issueId: string): Promise<IssueRecord | null> {
    const issue = this.store.issues.get(issueId);
    if (!issue || issue.workspaceId !== workspaceId) {
      return null;
    }
    return this.enrichIssue(issue);
  }

  async findByKey(workspaceId: string, key: string): Promise<IssueRecord | null> {
    const upper = key.toUpperCase();
    for (const issue of this.store.issues.values()) {
      if (issue.workspaceId === workspaceId && issue.key === upper) {
        return this.enrichIssue(issue);
      }
    }
    return null;
  }

  async create(input: CreateIssueInput): Promise<IssueRecord> {
    const project = this.store.projects.get(input.projectId);
    if (!project || project.workspaceId !== input.workspaceId) {
      throw new NotFoundError("Project was not found in this workspace");
    }

    const nextSeq = project.issueSequence + 1;
    this.store.projects.set(project.id, {
      ...project,
      issueSequence: nextSeq,
    });

    const labels = input.labels ? this.syncLabels(input.workspaceId, input.labels) : [];
    const now = new Date();
    const record: IssueRecord = {
      id: randomUUID(),
      workspaceId: input.workspaceId,
      projectId: input.projectId,
      projectKey: project.key,
      number: nextSeq,
      key: `${project.key}-${nextSeq}`,
      title: input.title,
      description: input.description,
      type: input.type,
      status: input.status,
      priority: input.priority,
      severity: input.severity,
      aiCategory: input.aiCategory ?? null,
      position: input.position,
      reporterId: input.actorId,
      reporterName: this.store.users.get(input.actorId)?.name ?? "Member",
      assigneeId: input.assigneeId ?? null,
      assigneeName: input.assigneeId
        ? (this.store.users.get(input.assigneeId)?.name ?? "Member")
        : null,
      labels,
      dueDate: input.dueDate ?? null,
      archivedAt: null,
      createdAt: now,
      updatedAt: now,
    };

    this.store.issues.set(record.id, record);
    if (record.assigneeId && record.assigneeId !== input.actorId) {
      const notifId = randomUUID();
      this.store.notifications.set(notifId, {
        id: notifId,
        workspaceId: input.workspaceId,
        userId: record.assigneeId,
        type: "ISSUE_ASSIGNED",
        title: `Assigned to ${record.key}`,
        body: `${record.reporterName} assigned you to "${record.title}".`,
        linkUrl: `/issues/${record.key}`,
        isRead: false,
        readAt: null,
        createdAt: now,
      });
    }

    this.store.activities.push({
      id: randomUUID(),
      workspaceId: input.workspaceId,
      projectId: input.projectId,
      issueId: record.id,
      actorId: input.actorId,
      action: "ISSUE_CREATED",
      metadata: {
        key: record.key,
        title: record.title,
        status: record.status,
      },
      createdAt: now,
    });

    return record;
  }

  async update(
    workspaceId: string,
    issueId: string,
    actorId: string,
    input: UpdateIssueInput,
    previousIssue: IssueRecord,
  ): Promise<IssueRecord> {
    const existing = this.store.issues.get(issueId);
    if (!existing || existing.workspaceId !== workspaceId) {
      throw new NotFoundError("Issue was not found in this workspace");
    }

    const labels =
      input.labels !== undefined ? this.syncLabels(workspaceId, input.labels) : existing.labels;
    const now = new Date();
    const updated: IssueRecord = {
      ...existing,
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.type !== undefined ? { type: input.type } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.priority !== undefined ? { priority: input.priority } : {}),
      ...(input.severity !== undefined ? { severity: input.severity } : {}),
      ...(input.aiCategory !== undefined ? { aiCategory: input.aiCategory } : {}),
      ...(input.assigneeId !== undefined ? { assigneeId: input.assigneeId } : {}),
      ...(input.dueDate !== undefined ? { dueDate: input.dueDate } : {}),
      ...(input.position !== undefined ? { position: input.position } : {}),
      labels,
      updatedAt: now,
    };

    this.store.issues.set(issueId, updated);
    const statusChanged = input.status !== undefined && input.status !== previousIssue.status;
    const assigneeChanged =
      input.assigneeId !== undefined &&
      input.assigneeId !== null &&
      input.assigneeId !== previousIssue.assigneeId;

    if (assigneeChanged && input.assigneeId && input.assigneeId !== actorId) {
      const notifId = randomUUID();
      this.store.notifications.set(notifId, {
        id: notifId,
        workspaceId,
        userId: input.assigneeId,
        type: "ISSUE_ASSIGNED",
        title: `Assigned to ${updated.key}`,
        body: `You were assigned to "${updated.title}".`,
        linkUrl: `/issues/${updated.key}`,
        isRead: false,
        readAt: null,
        createdAt: now,
      });
    }

    if (statusChanged) {
      const recipients = new Set<string>();
      if (previousIssue.reporterId !== actorId) recipients.add(previousIssue.reporterId);
      if (updated.assigneeId && updated.assigneeId !== actorId) {
        recipients.add(updated.assigneeId);
      }
      for (const recipientId of recipients) {
        const notifId = randomUUID();
        this.store.notifications.set(notifId, {
          id: notifId,
          workspaceId,
          userId: recipientId,
          type: "ISSUE_STATUS_CHANGED",
          title: `${updated.key} moved to ${updated.status}`,
          body: `"${updated.title}" changed from ${previousIssue.status} to ${updated.status}.`,
          linkUrl: `/issues/${updated.key}`,
          isRead: false,
          readAt: null,
          createdAt: now,
        });
      }
    }

    this.store.activities.push({
      id: randomUUID(),
      workspaceId,
      projectId: updated.projectId,
      issueId: updated.id,
      actorId,
      action: statusChanged ? "ISSUE_STATUS_CHANGED" : "ISSUE_UPDATED",
      metadata: {
        key: updated.key,
        updatedFields: Object.keys(input),
        ...(statusChanged ? { fromStatus: previousIssue.status, toStatus: updated.status } : {}),
      },
      createdAt: now,
    });

    return this.enrichIssue(updated);
  }

  async archive(workspaceId: string, issueId: string, actorId: string): Promise<IssueRecord> {
    const existing = this.store.issues.get(issueId);
    if (!existing || existing.workspaceId !== workspaceId) {
      throw new NotFoundError("Issue was not found in this workspace");
    }

    const now = new Date();
    const archived: IssueRecord = {
      ...existing,
      archivedAt: now,
      updatedAt: now,
    };

    this.store.issues.set(issueId, archived);
    this.store.activities.push({
      id: randomUUID(),
      workspaceId,
      projectId: archived.projectId,
      issueId: archived.id,
      actorId,
      action: "ISSUE_ARCHIVED",
      metadata: { key: archived.key },
      createdAt: now,
    });

    return this.enrichIssue(archived);
  }

  async restore(workspaceId: string, issueId: string, actorId: string): Promise<IssueRecord> {
    const existing = this.store.issues.get(issueId);
    if (!existing || existing.workspaceId !== workspaceId) {
      throw new NotFoundError("Issue was not found in this workspace");
    }

    const now = new Date();
    const restored: IssueRecord = {
      ...existing,
      archivedAt: null,
      updatedAt: now,
    };

    this.store.issues.set(issueId, restored);
    this.store.activities.push({
      id: randomUUID(),
      workspaceId,
      projectId: restored.projectId,
      issueId: restored.id,
      actorId,
      action: "ISSUE_RESTORED",
      metadata: { key: restored.key },
      createdAt: now,
    });

    return this.enrichIssue(restored);
  }

  async listActivities(workspaceId: string, issueId: string): Promise<IssueActivityRecord[]> {
    return this.store.activities
      .filter((a) => a.workspaceId === workspaceId && a.issueId === issueId)
      .map((a) => ({
        id: a.id ?? randomUUID(),
        action: a.action,
        actorId: a.actorId,
        actorName: this.store.users.get(a.actorId)?.name ?? "Member",
        metadata: a.metadata,
        createdAt: a.createdAt ?? new Date(),
      }))
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  async listLabels(workspaceId: string): Promise<IssueLabelRecord[]> {
    const wsLabels = this.store.issueLabels.get(workspaceId);
    if (!wsLabels) return [];
    return Array.from(wsLabels.values()).sort((a, b) => a.name.localeCompare(b.name));
  }
}

export class InMemoryCommentRepository implements CommentRepository {
  constructor(private readonly store: InMemoryDevTrackStore) {}

  async resolveIssueScope(
    workspaceId: string,
    issueRef: string,
  ): Promise<CommentIssueScope | null> {
    const upper = issueRef.toUpperCase();
    for (const issue of this.store.issues.values()) {
      if (issue.workspaceId !== workspaceId) continue;
      if (issue.id === issueRef || issue.key === upper) {
        return {
          id: issue.id,
          projectId: issue.projectId,
          key: issue.key,
          reporterId: issue.reporterId,
          assigneeId: issue.assigneeId,
          archivedAt: issue.archivedAt,
        };
      }
    }
    return null;
  }

  async listByIssue(
    workspaceId: string,
    issueId: string,
    query: ListCommentsQuery,
  ): Promise<{ comments: CommentRecord[]; total: number }> {
    const matching = Array.from(this.store.comments.values())
      .filter((c) => c.workspaceId === workspaceId && c.issueId === issueId)
      .sort((a, b) =>
        query.sortOrder === "asc"
          ? a.createdAt.getTime() - b.createdAt.getTime()
          : b.createdAt.getTime() - a.createdAt.getTime(),
      );
    const total = matching.length;
    const offset = (query.page - 1) * query.limit;
    return {
      comments: matching.slice(offset, offset + query.limit),
      total,
    };
  }

  async findById(
    workspaceId: string,
    issueId: string,
    commentId: string,
  ): Promise<CommentRecord | null> {
    const found = this.store.comments.get(commentId);
    if (!found || found.workspaceId !== workspaceId || found.issueId !== issueId) {
      return null;
    }
    return found;
  }

  async create(input: CreateCommentInput): Promise<CommentRecord> {
    const now = new Date();
    const author = this.store.users.get(input.actorId);
    const record: CommentRecord = {
      id: randomUUID(),
      workspaceId: input.workspaceId,
      issueId: input.issue.id,
      authorId: input.actorId,
      authorName: author?.name ?? "Member",
      authorAvatarUrl: author?.avatarUrl ?? null,
      body: input.body,
      editedAt: null,
      createdAt: now,
      updatedAt: now,
    };

    this.store.comments.set(record.id, record);
    const commentRecipients = new Set<string>();
    if (input.issue.reporterId !== input.actorId) commentRecipients.add(input.issue.reporterId);
    if (input.issue.assigneeId && input.issue.assigneeId !== input.actorId) {
      commentRecipients.add(input.issue.assigneeId);
    }
    for (const recipientId of commentRecipients) {
      const notifId = randomUUID();
      this.store.notifications.set(notifId, {
        id: notifId,
        workspaceId: input.workspaceId,
        userId: recipientId,
        type: "COMMENT_ADDED",
        title: `New comment on ${input.issue.key}`,
        body: `${record.authorName} commented on ${input.issue.key}.`,
        linkUrl: `/issues/${input.issue.key}`,
        isRead: false,
        readAt: null,
        createdAt: now,
      });
    }

    this.store.activities.push({
      id: randomUUID(),
      workspaceId: input.workspaceId,
      projectId: input.issue.projectId,
      issueId: input.issue.id,
      actorId: input.actorId,
      action: "COMMENT_ADDED",
      metadata: {
        key: input.issue.key,
        commentId: record.id,
      },
      createdAt: now,
    });

    return record;
  }

  async update(input: UpdateCommentInput): Promise<CommentRecord> {
    const existing = this.store.comments.get(input.commentId);
    if (
      !existing ||
      existing.workspaceId !== input.workspaceId ||
      existing.issueId !== input.issue.id
    ) {
      throw new NotFoundError("Comment was not found on this issue");
    }

    const now = new Date();
    const updated: CommentRecord = {
      ...existing,
      body: input.body,
      editedAt: now,
      updatedAt: now,
    };

    this.store.comments.set(updated.id, updated);
    this.store.activities.push({
      id: randomUUID(),
      workspaceId: input.workspaceId,
      projectId: input.issue.projectId,
      issueId: input.issue.id,
      actorId: input.actorId,
      action: "COMMENT_EDITED",
      metadata: {
        key: input.issue.key,
        commentId: updated.id,
      },
      createdAt: now,
    });

    return updated;
  }

  async delete(input: DeleteCommentInput): Promise<void> {
    const existing = this.store.comments.get(input.commentId);
    if (
      !existing ||
      existing.workspaceId !== input.workspaceId ||
      existing.issueId !== input.issue.id
    ) {
      throw new NotFoundError("Comment was not found on this issue");
    }

    this.store.comments.delete(input.commentId);
    this.store.activities.push({
      id: randomUUID(),
      workspaceId: input.workspaceId,
      projectId: input.issue.projectId,
      issueId: input.issue.id,
      actorId: input.actorId,
      action: "COMMENT_DELETED",
      metadata: {
        key: input.issue.key,
        commentId: input.commentId,
      },
      createdAt: new Date(),
    });
  }
}

export class InMemoryObjectStorageProvider implements ObjectStorageProvider {
  public readonly driver = "memory" as const;
  public readonly objects = new Map<string, { body: Buffer; contentType: string }>();

  async putObject(params: PutObjectParams): Promise<void> {
    this.objects.set(params.key, {
      body: Buffer.from(params.body),
      contentType: params.contentType,
    });
  }

  async getObjectBuffer(key: string): Promise<Buffer> {
    const entry = this.objects.get(key);
    if (!entry) {
      throw new NotFoundError("Attachment file was not found in storage");
    }
    return entry.body;
  }

  async deleteObject(key: string): Promise<void> {
    this.objects.delete(key);
  }

  async getSignedDownloadUrl(params: SignedUrlParams): Promise<string> {
    return createSignedLocalDownloadPath(params.attachmentId, params.key, params.expiresInSeconds);
  }
}

export class InMemoryAttachmentRepository implements AttachmentRepository {
  constructor(private readonly store: InMemoryDevTrackStore) {}

  async resolveIssueScope(
    workspaceId: string,
    issueRef: string,
  ): Promise<AttachmentIssueScope | null> {
    const upper = issueRef.toUpperCase();
    for (const issue of this.store.issues.values()) {
      if (issue.workspaceId !== workspaceId) continue;
      if (issue.id === issueRef || issue.key === upper) {
        return {
          id: issue.id,
          projectId: issue.projectId,
          key: issue.key,
          archivedAt: issue.archivedAt,
        };
      }
    }
    return null;
  }

  async listByIssue(workspaceId: string, issueId: string): Promise<AttachmentRecord[]> {
    return Array.from(this.store.attachments.values())
      .filter((a) => a.workspaceId === workspaceId && a.issueId === issueId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  async findById(
    workspaceId: string,
    issueId: string,
    attachmentId: string,
  ): Promise<AttachmentRecord | null> {
    const found = this.store.attachments.get(attachmentId);
    if (!found || found.workspaceId !== workspaceId || found.issueId !== issueId) {
      return null;
    }
    return found;
  }

  async findByIdForSignedDownload(attachmentId: string): Promise<AttachmentRecord | null> {
    return this.store.attachments.get(attachmentId) ?? null;
  }

  async create(input: CreateAttachmentInput): Promise<AttachmentRecord> {
    const now = new Date();
    const uploader = this.store.users.get(input.actorId);
    const record: AttachmentRecord = {
      id: randomUUID(),
      workspaceId: input.workspaceId,
      issueId: input.issue.id,
      uploadedById: input.actorId,
      uploadedByName: uploader?.name ?? "Member",
      fileName: input.fileName,
      mimeType: input.mimeType,
      sizeBytes: input.sizeBytes,
      storageKey: input.storageKey,
      createdAt: now,
    };

    this.store.attachments.set(record.id, record);
    this.store.activities.push({
      id: randomUUID(),
      workspaceId: input.workspaceId,
      projectId: input.issue.projectId,
      issueId: input.issue.id,
      actorId: input.actorId,
      action: "ATTACHMENT_UPLOADED",
      metadata: {
        key: input.issue.key,
        attachmentId: record.id,
        fileName: record.fileName,
        sizeBytes: record.sizeBytes,
      },
      createdAt: now,
    });

    return record;
  }

  async delete(input: DeleteAttachmentInput): Promise<void> {
    const existing = this.store.attachments.get(input.attachmentId);
    if (
      !existing ||
      existing.workspaceId !== input.workspaceId ||
      existing.issueId !== input.issue.id
    ) {
      throw new NotFoundError("Attachment was not found on this issue");
    }

    this.store.attachments.delete(input.attachmentId);
    this.store.activities.push({
      id: randomUUID(),
      workspaceId: input.workspaceId,
      projectId: input.issue.projectId,
      issueId: input.issue.id,
      actorId: input.actorId,
      action: "ATTACHMENT_DELETED",
      metadata: {
        key: input.issue.key,
        attachmentId: input.attachmentId,
        fileName: input.fileName,
      },
      createdAt: new Date(),
    });
  }
}

export class InMemoryActivityRepository implements ActivityRepository {
  constructor(private readonly store: InMemoryDevTrackStore) {}

  async listByWorkspace(
    workspaceId: string,
    query: ListWorkspaceActivitiesQuery,
  ): Promise<{ activities: WorkspaceActivityRecord[]; total: number }> {
    const matching = this.store.activities
      .filter((a) => {
        if (a.workspaceId !== workspaceId) return false;
        if (query.projectId !== undefined && a.projectId !== query.projectId) return false;
        return true;
      })
      .map((a) => {
        const issueKey =
          (a.issueId ? this.store.issues.get(a.issueId)?.key : undefined) ??
          (a.metadata && typeof a.metadata.key === "string" ? a.metadata.key : null);
        return {
          id: a.id ?? randomUUID(),
          workspaceId: a.workspaceId,
          projectId: a.projectId,
          issueId: a.issueId,
          issueKey: issueKey ?? null,
          actorId: a.actorId,
          actorName: this.store.users.get(a.actorId)?.name ?? "Member",
          action: a.action,
          metadata: a.metadata,
          createdAt: a.createdAt ?? new Date(0),
        };
      })
      .reverse()
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

    const total = matching.length;
    const offset = (query.page - 1) * query.limit;
    return {
      activities: matching.slice(offset, offset + query.limit),
      total,
    };
  }
}

export class InMemoryNotificationRepository implements NotificationRepository {
  constructor(private readonly store: InMemoryDevTrackStore) {}

  async listForUser(
    userId: string,
    query: ListNotificationsQuery,
  ): Promise<{ notifications: NotificationRecord[]; total: number; unreadCount: number }> {
    const base = Array.from(this.store.notifications.values())
      .filter((n) => {
        if (n.userId !== userId) return false;
        if (query.workspaceId !== undefined && n.workspaceId !== query.workspaceId) return false;
        return true;
      })
      .reverse()
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

    const unreadCount = base.filter((n) => !n.isRead).length;
    const filtered = query.unreadOnly ? base.filter((n) => !n.isRead) : base;
    const offset = (query.page - 1) * query.limit;
    return {
      notifications: filtered.slice(offset, offset + query.limit),
      total: filtered.length,
      unreadCount,
    };
  }

  async markRead(
    userId: string,
    notificationId: string,
    workspaceId?: string,
  ): Promise<NotificationRecord> {
    const existing = this.store.notifications.get(notificationId);
    if (
      !existing ||
      existing.userId !== userId ||
      (workspaceId !== undefined && existing.workspaceId !== workspaceId)
    ) {
      throw new NotFoundError("Notification was not found");
    }
    if (existing.isRead) return existing;

    const updated: NotificationRecord = {
      ...existing,
      isRead: true,
      readAt: new Date(),
    };
    this.store.notifications.set(updated.id, updated);
    return updated;
  }

  async markAllRead(userId: string, workspaceId?: string): Promise<number> {
    let count = 0;
    const now = new Date();
    for (const [id, item] of this.store.notifications.entries()) {
      if (item.userId !== userId || item.isRead) continue;
      if (workspaceId !== undefined && item.workspaceId !== workspaceId) continue;
      this.store.notifications.set(id, { ...item, isRead: true, readAt: now });
      count += 1;
    }
    return count;
  }

  async scanUpcomingDeadlines(
    workspaceId: string,
    withinHours: number,
  ): Promise<NotificationRecord[]> {
    const now = new Date();
    const horizon = now.getTime() + withinHours * 60 * 60 * 1000;
    const dedupeCutoff = now.getTime() - 24 * 60 * 60 * 1000;

    const seenKeys = new Set<string>();
    for (const item of this.store.notifications.values()) {
      if (
        item.workspaceId === workspaceId &&
        item.type === "DEADLINE_APPROACHING" &&
        item.createdAt.getTime() >= dedupeCutoff
      ) {
        seenKeys.add(`${item.userId}:${item.linkUrl ?? ""}`);
      }
    }

    const created: NotificationRecord[] = [];
    for (const issue of this.store.issues.values()) {
      if (
        issue.workspaceId !== workspaceId ||
        issue.archivedAt !== null ||
        issue.status === "DONE" ||
        !issue.assigneeId ||
        !issue.dueDate
      ) {
        continue;
      }
      const dueMs = issue.dueDate.getTime();
      if (dueMs < now.getTime() || dueMs > horizon) continue;

      const linkUrl = `/issues/${issue.key}`;
      const dedupeKey = `${issue.assigneeId}:${linkUrl}`;
      if (seenKeys.has(dedupeKey)) continue;

      seenKeys.add(dedupeKey);
      const hoursLeft = Math.max(1, Math.round((dueMs - now.getTime()) / (60 * 60 * 1000)));
      const record: NotificationRecord = {
        id: randomUUID(),
        workspaceId,
        userId: issue.assigneeId,
        type: "DEADLINE_APPROACHING",
        title: `Deadline approaching: ${issue.key}`,
        body: `${issue.key} ("${issue.title}") is due in ${hoursLeft}h.`,
        linkUrl,
        isRead: false,
        readAt: null,
        createdAt: now,
      };
      this.store.notifications.set(record.id, record);
      created.push(record);
    }

    return created;
  }
}

function cosineSimilarity(a: readonly number[], b: readonly number[]): number {
  const len = Math.min(a.length, b.length);
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i += 1) {
    const va = a[i] ?? 0;
    const vb = b[i] ?? 0;
    dot += va * vb;
    normA += va * va;
    normB += vb * vb;
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom <= 1e-12 ? 0 : dot / denom;
}

export class InMemoryIssueEmbeddingRepository implements IssueEmbeddingRepository {
  constructor(private readonly store: InMemoryDevTrackStore) {}

  async listIndexableIssues(
    workspaceId: string,
    projectId?: string,
    limit = 100,
  ): Promise<IndexableIssueRecord[]> {
    const items: IndexableIssueRecord[] = [];
    for (const issue of this.store.issues.values()) {
      if (issue.workspaceId !== workspaceId || issue.archivedAt !== null) continue;
      if (projectId && issue.projectId !== projectId) continue;
      const project = this.store.projects.get(issue.projectId);
      if (!project || project.archivedAt !== null) continue;

      const existing = this.store.issueEmbeddings.get(issue.id);
      items.push({
        id: issue.id,
        workspaceId: issue.workspaceId,
        projectId: issue.projectId,
        key: issue.key,
        title: issue.title,
        description: issue.description,
        status: issue.status,
        priority: issue.priority,
        type: issue.type,
        existingHash: existing?.contentHash ?? null,
        existingModel: existing?.model ?? null,
      });
    }
    return items.slice(0, limit);
  }

  async findIndexableIssueById(
    workspaceId: string,
    issueId: string,
  ): Promise<IndexableIssueRecord | null> {
    const issue = this.store.issues.get(issueId);
    if (!issue || issue.workspaceId !== workspaceId || issue.archivedAt !== null) {
      return null;
    }
    const existing = this.store.issueEmbeddings.get(issue.id);
    return {
      id: issue.id,
      workspaceId: issue.workspaceId,
      projectId: issue.projectId,
      key: issue.key,
      title: issue.title,
      description: issue.description,
      status: issue.status,
      priority: issue.priority,
      type: issue.type,
      existingHash: existing?.contentHash ?? null,
      existingModel: existing?.model ?? null,
    };
  }

  async upsertEmbedding(input: UpsertIssueEmbeddingInput): Promise<void> {
    this.store.issueEmbeddings.set(input.issueId, input);
  }

  async findSimilarIssues(params: FindSimilarIssuesParams): Promise<SimilarIssueRow[]> {
    const scored: SimilarIssueRow[] = [];

    for (const stored of this.store.issueEmbeddings.values()) {
      if (stored.workspaceId !== params.workspaceId) continue;
      if (params.projectId && stored.projectId !== params.projectId) continue;
      if (params.excludeIssueId && stored.issueId === params.excludeIssueId) continue;

      const issue = this.store.issues.get(stored.issueId);
      if (!issue || issue.workspaceId !== params.workspaceId || issue.archivedAt !== null) {
        continue;
      }

      const similarity = cosineSimilarity(params.queryVector, stored.embedding);
      if (similarity >= params.threshold) {
        scored.push({
          issueId: issue.id,
          projectId: issue.projectId,
          key: issue.key,
          title: issue.title,
          description: issue.description,
          status: issue.status,
          priority: issue.priority,
          type: issue.type,
          similarityScore: similarity,
        });
      }
    }

    scored.sort((a, b) => b.similarityScore - a.similarityScore);
    return scored.slice(0, params.limit);
  }
}

export class InMemoryAnalyticsRepository implements AnalyticsRepository {
  constructor(private readonly store: InMemoryDevTrackStore) {}

  async loadDataset(
    workspaceId: string,
    options: LoadAnalyticsDatasetOptions,
  ): Promise<AnalyticsDataset> {
    const projectMap = new Map(
      Array.from(this.store.projects.values())
        .filter((proj) => proj.workspaceId === workspaceId && proj.archivedAt === null)
        .map((proj) => [proj.id, proj]),
    );

    const projects = Array.from(projectMap.values())
      .filter((proj) => !options.projectId || proj.id === options.projectId)
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
      .map((proj) => ({
        id: proj.id,
        key: proj.key,
        name: proj.name,
        status: proj.status,
        deadline: proj.deadline,
        leadId: proj.leadId,
        leadName: proj.leadName,
        createdAt: proj.createdAt,
      }));

    const issues = Array.from(this.store.issues.values())
      .filter(
        (issue) =>
          issue.workspaceId === workspaceId &&
          issue.archivedAt === null &&
          projectMap.has(issue.projectId) &&
          (!options.projectId || issue.projectId === options.projectId),
      )
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
      .map((issue) => ({
        id: issue.id,
        projectId: issue.projectId,
        projectKey: issue.projectKey,
        projectName: projectMap.get(issue.projectId)?.name ?? issue.projectKey,
        key: issue.key,
        title: issue.title,
        type: issue.type,
        status: issue.status,
        priority: issue.priority,
        severity: issue.severity,
        assigneeId: issue.assigneeId,
        assigneeName: issue.assigneeName,
        labelNames: issue.labels.map((label) => label.name),
        dueDate: issue.dueDate,
        createdAt: issue.createdAt,
        updatedAt: issue.updatedAt,
      }));

    const activities = this.store.activities
      .filter(
        (act) =>
          act.workspaceId === workspaceId &&
          (!options.projectId || act.projectId === options.projectId) &&
          (act.createdAt ?? new Date(0)).getTime() >= options.activitySince.getTime(),
      )
      .sort(
        (a, b) => (a.createdAt ?? new Date(0)).getTime() - (b.createdAt ?? new Date(0)).getTime(),
      )
      .map((act, index) => ({
        id: act.id ?? `act-${index}`,
        projectId: act.projectId,
        issueId: act.issueId,
        action: act.action,
        metadata: act.metadata,
        createdAt: act.createdAt ?? new Date(),
      }));

    return { projects, issues, activities };
  }
}

export class InMemoryDoraRepository implements DoraRepository {
  constructor(private readonly store: InMemoryDevTrackStore) {}

  async findProjectScope(workspaceId: string, projectId: string): Promise<DoraProjectScope | null> {
    const project = this.store.projects.get(projectId);
    if (!project || project.workspaceId !== workspaceId) {
      return null;
    }
    return {
      id: project.id,
      key: project.key,
      name: project.name,
      archivedAt: project.archivedAt,
    };
  }

  async findProjectByKey(workspaceId: string, key: string): Promise<DoraProjectScope | null> {
    const normalized = key.toUpperCase();
    for (const project of this.store.projects.values()) {
      if (project.workspaceId === workspaceId && project.key === normalized) {
        return {
          id: project.id,
          key: project.key,
          name: project.name,
          archivedAt: project.archivedAt,
        };
      }
    }
    return null;
  }

  async listDeployments(
    workspaceId: string,
    filters: ListDeploymentsFilters,
  ): Promise<DeploymentEventRecord[]> {
    return Array.from(this.store.deploymentEvents.values())
      .filter((event) => {
        if (event.workspaceId !== workspaceId) return false;
        const proj = this.store.projects.get(event.projectId);
        if (!proj || proj.archivedAt !== null) return false;
        if (event.deployedAt.getTime() < filters.since.getTime()) return false;
        if (filters.projectId && event.projectId !== filters.projectId) return false;
        if (filters.environment && event.environment !== filters.environment) return false;
        return true;
      })
      .sort((a, b) => a.deployedAt.getTime() - b.deployedAt.getTime());
  }

  async createDeployment(input: CreateDeploymentInput): Promise<DeploymentEventRecord> {
    const proj = this.store.projects.get(input.projectId);
    if (!proj) {
      throw new NotFoundError("Project was not found");
    }
    const actor = input.triggeredById ? this.store.users.get(input.triggeredById) : null;
    const record: DeploymentEventRecord = {
      id: randomUUID(),
      workspaceId: input.workspaceId,
      projectId: input.projectId,
      projectKey: proj.key,
      projectName: proj.name,
      triggeredById: input.triggeredById,
      triggeredByName: actor?.name ?? null,
      environment: input.environment,
      commitSha: input.commitSha,
      versionTag: input.versionTag ?? null,
      status: input.status,
      deployedAt: input.deployedAt,
      commitTimestamp: input.commitTimestamp ?? null,
      recoveredAt: input.recoveredAt ?? null,
      source: input.source,
      createdAt: new Date(),
    };
    this.store.deploymentEvents.set(record.id, record);
    return record;
  }

  async findDeploymentById(
    workspaceId: string,
    deploymentId: string,
  ): Promise<DeploymentEventRecord | null> {
    const found = this.store.deploymentEvents.get(deploymentId);
    if (!found || found.workspaceId !== workspaceId) {
      return null;
    }
    return found;
  }

  async markRecovered(input: MarkDeploymentRecoveredInput): Promise<DeploymentEventRecord> {
    const found = this.store.deploymentEvents.get(input.deploymentId);
    if (!found || found.workspaceId !== input.workspaceId) {
      throw new NotFoundError("Deployment event was not found");
    }
    const updated: DeploymentEventRecord = {
      ...found,
      recoveredAt: input.recoveredAt,
    };
    this.store.deploymentEvents.set(updated.id, updated);
    return updated;
  }
}
