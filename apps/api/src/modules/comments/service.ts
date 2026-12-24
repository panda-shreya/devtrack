import { API_ERROR_CODES, type WorkspaceRole } from "@devtrack/shared";
import { hasRolePermission, PERMISSION_POLICIES } from "../../middleware/rbac.js";
import { NoopRealtimeEventBus, type RealtimeEventBus } from "../../sockets/realtime-bus.js";
import type { PaginationMeta } from "../../utils/api-response.js";
import { ForbiddenError, NotFoundError, ValidationError } from "../../utils/errors.js";
import { buildPaginationMeta } from "../../utils/prisma-helpers.js";
import type { CommentIssueScope, CommentRecord, CommentRepository } from "./repository.js";
import type { CommentBody, ListCommentsQuery } from "./validator.js";

export class CommentService {
  constructor(
    private readonly commentRepository: CommentRepository,
    private readonly realtimeBus: RealtimeEventBus = new NoopRealtimeEventBus(),
  ) {}

  private async resolveIssueOrThrow(
    workspaceId: string,
    issueRef: string,
  ): Promise<CommentIssueScope> {
    const issue = await this.commentRepository.resolveIssueScope(workspaceId, issueRef);
    if (!issue) {
      throw new NotFoundError("Issue was not found in this workspace");
    }
    return issue;
  }

  async listComments(
    workspaceId: string,
    issueRef: string,
    query: ListCommentsQuery,
  ): Promise<{ comments: CommentRecord[]; pagination: PaginationMeta }> {
    const issue = await this.resolveIssueOrThrow(workspaceId, issueRef);
    const { comments, total } = await this.commentRepository.listByIssue(
      workspaceId,
      issue.id,
      query,
    );

    return {
      comments,
      pagination: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  async createComment(
    workspaceId: string,
    issueRef: string,
    actorId: string,
    body: CommentBody,
  ): Promise<CommentRecord> {
    const issue = await this.resolveIssueOrThrow(workspaceId, issueRef);
    if (issue.archivedAt !== null) {
      throw new ValidationError("Cannot add comments to an archived issue", [
        { field: "issueId", message: "Restore the archived issue before commenting" },
      ]);
    }

    const created = await this.commentRepository.create({
      workspaceId,
      issue,
      actorId,
      body: body.body,
    });

    const nowIso = new Date().toISOString();
    this.realtimeBus.emitCommentCreated({
      workspaceId,
      projectId: issue.projectId,
      issueId: issue.id,
      issueKey: issue.key,
      commentId: created.id,
      actorId,
      authorName: created.authorName,
      timestamp: nowIso,
    });

    const recipients: string[] = [];
    if (issue.reporterId !== actorId) recipients.push(issue.reporterId);
    if (issue.assigneeId && issue.assigneeId !== actorId) recipients.push(issue.assigneeId);
    if (recipients.length > 0) {
      this.realtimeBus.emitNotification({
        workspaceId,
        userIds: recipients,
        type: "COMMENT_ADDED",
        issueKey: issue.key,
        title: `New comment on ${issue.key}`,
        body: `${created.authorName} commented on ${issue.key}.`,
        timestamp: nowIso,
      });
    }

    return created;
  }

  async updateComment(
    workspaceId: string,
    issueRef: string,
    commentId: string,
    actorId: string,
    body: CommentBody,
  ): Promise<CommentRecord> {
    const issue = await this.resolveIssueOrThrow(workspaceId, issueRef);
    const existing = await this.commentRepository.findById(workspaceId, issue.id, commentId);
    if (!existing) {
      throw new NotFoundError("Comment was not found on this issue");
    }

    if (existing.authorId !== actorId) {
      throw new ForbiddenError(
        "Only the comment author can edit this comment",
        API_ERROR_CODES.FORBIDDEN_INSUFFICIENT_ROLE,
      );
    }

    if (existing.body === body.body) {
      return existing;
    }

    const updated = await this.commentRepository.update({
      workspaceId,
      issue,
      commentId,
      actorId,
      body: body.body,
    });
    this.realtimeBus.emitCommentUpdated({
      workspaceId,
      projectId: issue.projectId,
      issueId: issue.id,
      issueKey: issue.key,
      commentId: updated.id,
      actorId,
      authorName: updated.authorName,
      timestamp: new Date().toISOString(),
    });
    return updated;
  }

  async deleteComment(
    workspaceId: string,
    issueRef: string,
    commentId: string,
    actorId: string,
    actorRole: WorkspaceRole,
  ): Promise<void> {
    const issue = await this.resolveIssueOrThrow(workspaceId, issueRef);
    const existing = await this.commentRepository.findById(workspaceId, issue.id, commentId);
    if (!existing) {
      throw new NotFoundError("Comment was not found on this issue");
    }

    const canModerate = hasRolePermission(actorRole, PERMISSION_POLICIES.MODERATE_COMMENTS);
    if (existing.authorId !== actorId && !canModerate) {
      throw new ForbiddenError(
        "Only the comment author or a workspace admin/manager can delete this comment",
        API_ERROR_CODES.FORBIDDEN_INSUFFICIENT_ROLE,
      );
    }

    await this.commentRepository.delete({
      workspaceId,
      issue,
      commentId,
      actorId,
    });

    this.realtimeBus.emitCommentDeleted({
      workspaceId,
      projectId: issue.projectId,
      issueId: issue.id,
      issueKey: issue.key,
      commentId,
      actorId,
      timestamp: new Date().toISOString(),
    });
  }
}
