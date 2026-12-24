import type { PaginationMeta } from "../../utils/api-response.js";
import { NoopCacheStore, type CacheStatus, type CacheStore } from "../../utils/cache.js";
import {
  CACHE_TTL_SECONDS,
  cacheKeys,
  invalidateWorkspaceDataCache,
} from "../../utils/cache-keys.js";
import { ConflictError, NotFoundError, ValidationError } from "../../utils/errors.js";
import { buildPaginationMeta } from "../../utils/prisma-helpers.js";
import type {
  ProjectMemberRecord,
  ProjectOverviewRecord,
  ProjectRecord,
  ProjectRepository,
  UpdateProjectInput,
} from "./repository.js";
import type {
  AddProjectMemberBody,
  CreateProjectBody,
  ListProjectsQuery,
  UpdateProjectBody,
  UpdateProjectMemberBody,
} from "./validator.js";

export interface ProjectListResponse {
  projects: ProjectRecord[];
  pagination: PaginationMeta;
  cacheStatus?: CacheStatus;
}

export class ProjectService {
  constructor(
    private readonly projectRepository: ProjectRepository,
    private readonly cache: CacheStore = new NoopCacheStore(),
  ) {}

  private async validateLeadMembership(
    workspaceId: string,
    leadId: string | null | undefined,
  ): Promise<void> {
    if (!leadId) {
      return;
    }
    const isMember = await this.projectRepository.isWorkspaceMember(workspaceId, leadId);
    if (!isMember) {
      throw new ValidationError("Invalid project lead", [
        { field: "leadId", message: "Lead user must belong to the target workspace" },
      ]);
    }
  }

  private async requireProject(workspaceId: string, projectId: string): Promise<ProjectRecord> {
    const project = await this.projectRepository.findById(workspaceId, projectId);
    if (!project) {
      throw new NotFoundError("Project was not found in this workspace");
    }
    return project;
  }

  async listProjects(
    workspaceId: string,
    actorId: string,
    query: ListProjectsQuery,
  ): Promise<ProjectListResponse> {
    await this.projectRepository.assertWorkspaceAccess(workspaceId, actorId);

    const key = cacheKeys.projectsList(workspaceId, query);
    const { value, cacheStatus } = await this.cache.getOrSet<{
      projects: ProjectRecord[];
      pagination: PaginationMeta;
    }>(key, CACHE_TTL_SECONDS.PROJECT_LIST, async () => {
      const { items, total } = await this.projectRepository.list({
        workspaceId,
        page: query.page,
        limit: query.limit,
        status: query.status,
        search: query.search,
        includeArchived: query.includeArchived,
        sortBy: query.sortBy,
        sortOrder: query.sortOrder,
      });

      return {
        projects: items,
        pagination: buildPaginationMeta(query.page, query.limit, total),
      };
    });

    return {
      ...value,
      cacheStatus,
    };
  }

  async getProjectByIdWithCacheStatus(
    workspaceId: string,
    projectId: string,
    actorId: string,
  ): Promise<{ project: ProjectRecord; cacheStatus: CacheStatus }> {
    await this.projectRepository.assertWorkspaceAccess(workspaceId, actorId);
    const key = cacheKeys.projectDetail(workspaceId, projectId);
    const { value, cacheStatus } = await this.cache.getOrSet(
      key,
      CACHE_TTL_SECONDS.PROJECT_DETAIL,
      () => this.requireProject(workspaceId, projectId),
    );
    return { project: value, cacheStatus };
  }

  async getProjectById(
    workspaceId: string,
    projectId: string,
    actorId: string,
  ): Promise<ProjectRecord> {
    const res = await this.getProjectByIdWithCacheStatus(workspaceId, projectId, actorId);
    return res.project;
  }

  async getProjectOverviewWithCacheStatus(
    workspaceId: string,
    projectId: string,
    actorId: string,
  ): Promise<{ overview: ProjectOverviewRecord; cacheStatus: CacheStatus }> {
    await this.projectRepository.assertWorkspaceAccess(workspaceId, actorId);
    const key = cacheKeys.projectOverview(workspaceId, projectId);
    const { value, cacheStatus } = await this.cache.getOrSet(
      key,
      CACHE_TTL_SECONDS.PROJECT_OVERVIEW,
      async () => {
        const overview = await this.projectRepository.getOverview(workspaceId, projectId);
        if (!overview) {
          throw new NotFoundError("Project was not found in this workspace");
        }
        return overview;
      },
    );
    return { overview: value, cacheStatus };
  }

  async getProjectOverview(
    workspaceId: string,
    projectId: string,
    actorId: string,
  ): Promise<ProjectOverviewRecord> {
    const res = await this.getProjectOverviewWithCacheStatus(workspaceId, projectId, actorId);
    return res.overview;
  }

  async createProject(
    workspaceId: string,
    actorId: string,
    body: CreateProjectBody,
  ): Promise<ProjectRecord> {
    await this.projectRepository.assertWorkspaceAccess(workspaceId, actorId);
    await this.validateLeadMembership(workspaceId, body.leadId);

    const keyTaken = await this.projectRepository.existsByKey(workspaceId, body.key);
    if (keyTaken) {
      throw new ConflictError(`Project key '${body.key}' already exists in this workspace`);
    }

    const created = await this.projectRepository.create({
      workspaceId,
      actorId,
      name: body.name,
      key: body.key,
      description: body.description,
      status: body.status,
      deadline: body.deadline,
      leadId: body.leadId,
    });
    await invalidateWorkspaceDataCache(this.cache, workspaceId, created.id);
    return created;
  }

  async updateProject(
    workspaceId: string,
    projectId: string,
    actorId: string,
    body: UpdateProjectBody,
  ): Promise<ProjectRecord> {
    await this.projectRepository.assertWorkspaceAccess(workspaceId, actorId);
    await this.requireProject(workspaceId, projectId);
    await this.validateLeadMembership(workspaceId, body.leadId);

    const updateInput: UpdateProjectInput = {
      name: body.name,
      description: body.description,
      status: body.status,
      deadline: body.deadline,
      leadId: body.leadId,
    };

    const updated = await this.projectRepository.update(
      workspaceId,
      projectId,
      actorId,
      updateInput,
    );
    await invalidateWorkspaceDataCache(this.cache, workspaceId, projectId);
    return updated;
  }

  async archiveProject(
    workspaceId: string,
    projectId: string,
    actorId: string,
  ): Promise<ProjectRecord> {
    await this.projectRepository.assertWorkspaceAccess(workspaceId, actorId);
    const existing = await this.requireProject(workspaceId, projectId);

    if (existing.archivedAt !== null) {
      return existing;
    }

    const archived = await this.projectRepository.archive(workspaceId, projectId, actorId);
    await invalidateWorkspaceDataCache(this.cache, workspaceId, projectId);
    return archived;
  }

  async restoreProject(
    workspaceId: string,
    projectId: string,
    actorId: string,
  ): Promise<ProjectRecord> {
    await this.projectRepository.assertWorkspaceAccess(workspaceId, actorId);
    const existing = await this.requireProject(workspaceId, projectId);

    if (existing.archivedAt === null && existing.status !== "ARCHIVED") {
      return existing;
    }

    const restored = await this.projectRepository.restore(workspaceId, projectId, actorId);
    await invalidateWorkspaceDataCache(this.cache, workspaceId, projectId);
    return restored;
  }

  async listProjectMembers(
    workspaceId: string,
    projectId: string,
    actorId: string,
  ): Promise<ProjectMemberRecord[]> {
    await this.projectRepository.assertWorkspaceAccess(workspaceId, actorId);
    await this.requireProject(workspaceId, projectId);
    return this.projectRepository.listMembers(workspaceId, projectId);
  }

  async addProjectMember(
    workspaceId: string,
    projectId: string,
    actorId: string,
    body: AddProjectMemberBody,
  ): Promise<ProjectMemberRecord> {
    await this.projectRepository.assertWorkspaceAccess(workspaceId, actorId);
    await this.requireProject(workspaceId, projectId);

    const belongs = await this.projectRepository.workspaceMemberBelongs(
      workspaceId,
      body.workspaceMemberId,
    );
    if (!belongs) {
      throw new ValidationError("Invalid project member", [
        {
          field: "workspaceMemberId",
          message: "Member must belong to the target workspace",
        },
      ]);
    }

    const member = await this.projectRepository.addMember(
      workspaceId,
      projectId,
      body.workspaceMemberId,
      body.projectRole,
      actorId,
    );
    await invalidateWorkspaceDataCache(this.cache, workspaceId, projectId);
    return member;
  }

  async updateProjectMemberRole(
    workspaceId: string,
    projectId: string,
    projectMemberId: string,
    actorId: string,
    body: UpdateProjectMemberBody,
  ): Promise<ProjectMemberRecord> {
    await this.projectRepository.assertWorkspaceAccess(workspaceId, actorId);
    await this.requireProject(workspaceId, projectId);
    const updated = await this.projectRepository.updateMemberRole(
      workspaceId,
      projectId,
      projectMemberId,
      body.projectRole,
      actorId,
    );
    await invalidateWorkspaceDataCache(this.cache, workspaceId, projectId);
    return updated;
  }

  async removeProjectMember(
    workspaceId: string,
    projectId: string,
    projectMemberId: string,
    actorId: string,
  ): Promise<void> {
    await this.projectRepository.assertWorkspaceAccess(workspaceId, actorId);
    await this.requireProject(workspaceId, projectId);
    await this.projectRepository.removeMember(workspaceId, projectId, projectMemberId, actorId);
    await invalidateWorkspaceDataCache(this.cache, workspaceId, projectId);
  }
}
