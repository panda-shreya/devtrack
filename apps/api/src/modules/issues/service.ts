import { createHash } from "node:crypto";
import { API_ERROR_CODES, type WorkspaceRole } from "@devtrack/shared";
import type { JobQueueService } from "../../jobs/job-service.js";
import { QUEUE_NAMES } from "../../jobs/queue-definitions.js";
import { hasRolePermission, PERMISSION_POLICIES } from "../../middleware/rbac.js";
import { NoopRealtimeEventBus, type RealtimeEventBus } from "../../sockets/realtime-bus.js";
import type { PaginationMeta } from "../../utils/api-response.js";
import { NoopCacheStore, type CacheStatus, type CacheStore } from "../../utils/cache.js";
import {
  CACHE_TTL_SECONDS,
  cacheKeys,
  invalidateWorkspaceDataCache,
} from "../../utils/cache-keys.js";
import { ForbiddenError, NotFoundError, ValidationError } from "../../utils/errors.js";
import { buildPaginationMeta } from "../../utils/prisma-helpers.js";
import type {
  IssueActivityRecord,
  IssueLabelRecord,
  IssueRecord,
  IssueRepository,
  UpdateIssueInput,
} from "./repository.js";
import type { CreateIssueBody, ListIssuesQuery, UpdateIssueBody } from "./validator.js";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface IssueListResponse {
  issues: IssueRecord[];
  pagination: PaginationMeta;
}

export class IssueService {
  constructor(
    private readonly issueRepository: IssueRepository,
    private readonly cache: CacheStore = new NoopCacheStore(),
    private readonly jobQueue?: JobQueueService,
    private readonly realtimeBus: RealtimeEventBus = new NoopRealtimeEventBus(),
  ) {}

  private enqueueEmbeddingRefresh(
    issue: IssueRecord,
    trigger: "issue_created" | "issue_updated",
  ): void {
    if (!this.jobQueue) return;
    const contentHash = createHash("sha256")
      .update(`${issue.title}\n\n${issue.description}`)
      .digest("hex")
      .slice(0, 16);

    void this.jobQueue
      .enqueue(
        QUEUE_NAMES.EMBEDDING_GENERATION,
        {
          workspaceId: issue.workspaceId,
          issueId: issue.id,
          requestId: `auto_${trigger}_${issue.id}`,
          trigger,
          contentHash,
        },
        { idempotencyKey: `embed_${issue.workspaceId}_${issue.id}_${contentHash}` },
      )
      .catch(() => {
        // Non-blocking best-effort queue dispatch; duplicate search lazily backfills stale issues
      });
  }

  private async validateAssigneeMembership(
    workspaceId: string,
    assigneeId: string | null | undefined,
  ): Promise<void> {
    if (!assigneeId) {
      return;
    }
    const isMember = await this.issueRepository.isWorkspaceMember(workspaceId, assigneeId);
    if (!isMember) {
      throw new ValidationError("Invalid issue assignee", [
        { field: "assigneeId", message: "Assignee must belong to the target workspace" },
      ]);
    }
  }

  private assertAssigneePermission(
    role: WorkspaceRole,
    actorId: string,
    assigneeId: string | null | undefined,
  ): void {
    if (
      assigneeId !== undefined &&
      assigneeId !== null &&
      assigneeId !== actorId &&
      !hasRolePermission(role, PERMISSION_POLICIES.ASSIGN_ISSUE)
    ) {
      throw new ForbiddenError(
        "Only workspace admins or managers can assign issues to other members",
        API_ERROR_CODES.FORBIDDEN_INSUFFICIENT_ROLE,
      );
    }
  }

  private async resolveIssueRef(workspaceId: string, issueRef: string): Promise<IssueRecord> {
    const issue = UUID_REGEX.test(issueRef)
      ? await this.issueRepository.findById(workspaceId, issueRef)
      : await this.issueRepository.findByKey(workspaceId, issueRef);

    if (!issue) {
      throw new NotFoundError("Issue was not found in this workspace");
    }
    return issue;
  }

  async listIssues(
    workspaceId: string,
    actorId: string,
    query: ListIssuesQuery,
  ): Promise<IssueListResponse> {
    await this.issueRepository.assertWorkspaceAccess(workspaceId, actorId);

    if (query.projectId) {
      const project = await this.issueRepository.findProjectScope(workspaceId, query.projectId);
      if (!project) {
        throw new NotFoundError("Project was not found in this workspace");
      }
    }

    const { items, total } = await this.issueRepository.list({
      workspaceId,
      page: query.page,
      limit: query.limit,
      projectId: query.projectId,
      status: query.status,
      priority: query.priority,
      severity: query.severity,
      type: query.type,
      assigneeId: query.assigneeId,
      label: query.label,
      search: query.search,
      includeArchived: query.includeArchived,
      sortBy: query.sortBy,
      sortOrder: query.sortOrder,
    });

    return {
      issues: items,
      pagination: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  async getIssueByRef(
    workspaceId: string,
    issueRef: string,
    actorId: string,
  ): Promise<IssueRecord> {
    await this.issueRepository.assertWorkspaceAccess(workspaceId, actorId);
    return this.resolveIssueRef(workspaceId, issueRef);
  }

  async createIssue(
    workspaceId: string,
    actorId: string,
    body: CreateIssueBody,
  ): Promise<IssueRecord> {
    const role = await this.issueRepository.assertWorkspaceAccess(workspaceId, actorId);
    this.assertAssigneePermission(role, actorId, body.assigneeId);
    await this.validateAssigneeMembership(workspaceId, body.assigneeId);

    const project = await this.issueRepository.findProjectScope(workspaceId, body.projectId);
    if (!project) {
      throw new NotFoundError("Project was not found in this workspace");
    }

    if (project.archivedAt !== null) {
      throw new ValidationError("Cannot create issues in an archived project", [
        { field: "projectId", message: "Target project is archived" },
      ]);
    }

    const created = await this.issueRepository.create({
      workspaceId,
      projectId: body.projectId,
      actorId,
      title: body.title,
      description: body.description,
      type: body.type,
      status: body.status,
      priority: body.priority,
      severity: body.severity,
      aiCategory: body.aiCategory,
      assigneeId: body.assigneeId,
      dueDate: body.dueDate,
      position: body.position,
      labels: body.labels,
    });
    await invalidateWorkspaceDataCache(this.cache, workspaceId, created.projectId);
    this.enqueueEmbeddingRefresh(created, "issue_created");

    const nowIso = new Date().toISOString();
    this.realtimeBus.emitIssueCreated({
      workspaceId,
      projectId: created.projectId,
      issueId: created.id,
      issueKey: created.key,
      actorId,
      status: created.status,
      position: created.position,
      timestamp: nowIso,
    });
    if (created.assigneeId && created.assigneeId !== actorId) {
      this.realtimeBus.emitNotification({
        workspaceId,
        userIds: [created.assigneeId],
        type: "ISSUE_ASSIGNED",
        issueKey: created.key,
        title: `Assigned to ${created.key}`,
        body: `You were assigned to "${created.title}".`,
        timestamp: nowIso,
      });
    }

    return created;
  }

  async updateIssue(
    workspaceId: string,
    issueId: string,
    actorId: string,
    body: UpdateIssueBody,
  ): Promise<IssueRecord> {
    const role = await this.issueRepository.assertWorkspaceAccess(workspaceId, actorId);

    const existing = await this.issueRepository.findById(workspaceId, issueId);
    if (!existing) {
      throw new NotFoundError("Issue was not found in this workspace");
    }

    if (!hasRolePermission(role, PERMISSION_POLICIES.ASSIGN_ISSUE)) {
      const ownsOrAssigned = existing.reporterId === actorId || existing.assigneeId === actorId;
      if (!ownsOrAssigned) {
        throw new ForbiddenError(
          "Developers can only update issues they reported or are assigned to",
          API_ERROR_CODES.FORBIDDEN_INSUFFICIENT_ROLE,
        );
      }
      this.assertAssigneePermission(role, actorId, body.assigneeId);
    }

    await this.validateAssigneeMembership(workspaceId, body.assigneeId);

    const updateInput: UpdateIssueInput = {
      title: body.title,
      description: body.description,
      type: body.type,
      status: body.status,
      priority: body.priority,
      severity: body.severity,
      aiCategory: body.aiCategory,
      assigneeId: body.assigneeId,
      dueDate: body.dueDate,
      position: body.position,
      labels: body.labels,
    };

    const updated = await this.issueRepository.update(
      workspaceId,
      issueId,
      actorId,
      updateInput,
      existing,
    );
    await invalidateWorkspaceDataCache(this.cache, workspaceId, updated.projectId);
    if (body.title !== undefined || body.description !== undefined) {
      this.enqueueEmbeddingRefresh(updated, "issue_updated");
    }

    const nowIso = new Date().toISOString();
    const statusChanged = body.status !== undefined && body.status !== existing.status;
    const positionChanged = body.position !== undefined && body.position !== existing.position;
    const issuePayload = {
      workspaceId,
      projectId: updated.projectId,
      issueId: updated.id,
      issueKey: updated.key,
      actorId,
      status: updated.status,
      previousStatus: existing.status,
      position: updated.position,
      updatedFields: Object.keys(body),
      timestamp: nowIso,
    };

    this.realtimeBus.emitIssueUpdated(issuePayload);
    if (statusChanged || positionChanged) {
      this.realtimeBus.emitKanbanMoved(issuePayload);
    }

    if (
      updated.assigneeId &&
      updated.assigneeId !== existing.assigneeId &&
      updated.assigneeId !== actorId
    ) {
      this.realtimeBus.emitNotification({
        workspaceId,
        userIds: [updated.assigneeId],
        type: "ISSUE_ASSIGNED",
        issueKey: updated.key,
        title: `Assigned to ${updated.key}`,
        body: `You were assigned to "${updated.title}".`,
        timestamp: nowIso,
      });
    }

    if (statusChanged && body.status) {
      const recipients: string[] = [];
      if (existing.reporterId !== actorId) recipients.push(existing.reporterId);
      if (updated.assigneeId && updated.assigneeId !== actorId) {
        recipients.push(updated.assigneeId);
      }
      if (recipients.length > 0) {
        this.realtimeBus.emitNotification({
          workspaceId,
          userIds: recipients,
          type: "ISSUE_STATUS_CHANGED",
          issueKey: updated.key,
          title: `${updated.key} moved to ${body.status}`,
          body: `"${updated.title}" changed from ${existing.status} to ${body.status}.`,
          timestamp: nowIso,
        });
      }
    }

    return updated;
  }

  async archiveIssue(workspaceId: string, issueId: string, actorId: string): Promise<IssueRecord> {
    await this.issueRepository.assertWorkspaceAccess(workspaceId, actorId);

    const existing = await this.issueRepository.findById(workspaceId, issueId);
    if (!existing) {
      throw new NotFoundError("Issue was not found in this workspace");
    }

    if (existing.archivedAt !== null) {
      return existing;
    }

    const archived = await this.issueRepository.archive(workspaceId, issueId, actorId);
    await invalidateWorkspaceDataCache(this.cache, workspaceId, archived.projectId);
    this.realtimeBus.emitIssueArchived({
      workspaceId,
      projectId: archived.projectId,
      issueId: archived.id,
      issueKey: archived.key,
      actorId,
      status: archived.status,
      timestamp: new Date().toISOString(),
    });
    return archived;
  }

  async restoreIssue(workspaceId: string, issueId: string, actorId: string): Promise<IssueRecord> {
    await this.issueRepository.assertWorkspaceAccess(workspaceId, actorId);

    const existing = await this.issueRepository.findById(workspaceId, issueId);
    if (!existing) {
      throw new NotFoundError("Issue was not found in this workspace");
    }

    if (existing.archivedAt === null) {
      return existing;
    }

    const restored = await this.issueRepository.restore(workspaceId, issueId, actorId);
    await invalidateWorkspaceDataCache(this.cache, workspaceId, restored.projectId);
    this.realtimeBus.emitIssueRestored({
      workspaceId,
      projectId: restored.projectId,
      issueId: restored.id,
      issueKey: restored.key,
      actorId,
      status: restored.status,
      timestamp: new Date().toISOString(),
    });
    return restored;
  }

  async listActivities(
    workspaceId: string,
    issueRef: string,
    actorId: string,
  ): Promise<IssueActivityRecord[]> {
    await this.issueRepository.assertWorkspaceAccess(workspaceId, actorId);
    const issue = await this.resolveIssueRef(workspaceId, issueRef);
    return this.issueRepository.listActivities(workspaceId, issue.id);
  }

  async listWorkspaceLabelsWithCacheStatus(
    workspaceId: string,
    actorId: string,
  ): Promise<{ labels: IssueLabelRecord[]; cacheStatus: CacheStatus }> {
    await this.issueRepository.assertWorkspaceAccess(workspaceId, actorId);
    const { value, cacheStatus } = await this.cache.getOrSet(
      cacheKeys.workspaceLabels(workspaceId),
      CACHE_TTL_SECONDS.WORKSPACE_LABELS,
      () => this.issueRepository.listLabels(workspaceId),
    );
    return { labels: value, cacheStatus };
  }

  async listWorkspaceLabels(workspaceId: string, actorId: string): Promise<IssueLabelRecord[]> {
    const res = await this.listWorkspaceLabelsWithCacheStatus(workspaceId, actorId);
    return res.labels;
  }
}
