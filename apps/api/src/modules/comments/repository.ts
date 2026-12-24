import type { Prisma, PrismaClient } from "@prisma/client";
import { getPrismaClient } from "../../config/prisma.js";
import { NotFoundError } from "../../utils/errors.js";
import { isPrismaNotFoundError } from "../../utils/prisma-helpers.js";
import type { ListCommentsQuery } from "./validator.js";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface CommentRecord {
  id: string;
  workspaceId: string;
  issueId: string;
  authorId: string;
  authorName: string;
  authorAvatarUrl: string | null;
  body: string;
  editedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface CommentIssueScope {
  id: string;
  projectId: string;
  key: string;
  reporterId: string;
  assigneeId: string | null;
  archivedAt: Date | null;
}

export interface CreateCommentInput {
  workspaceId: string;
  issue: CommentIssueScope;
  actorId: string;
  body: string;
}

export interface UpdateCommentInput {
  workspaceId: string;
  issue: CommentIssueScope;
  commentId: string;
  actorId: string;
  body: string;
}

export interface DeleteCommentInput {
  workspaceId: string;
  issue: CommentIssueScope;
  commentId: string;
  actorId: string;
}

export interface CommentRepository {
  resolveIssueScope(workspaceId: string, issueRef: string): Promise<CommentIssueScope | null>;
  listByIssue(
    workspaceId: string,
    issueId: string,
    query: ListCommentsQuery,
  ): Promise<{ comments: CommentRecord[]; total: number }>;
  findById(workspaceId: string, issueId: string, commentId: string): Promise<CommentRecord | null>;
  create(input: CreateCommentInput): Promise<CommentRecord>;
  update(input: UpdateCommentInput): Promise<CommentRecord>;
  delete(input: DeleteCommentInput): Promise<void>;
}

const commentSelect = {
  id: true,
  workspaceId: true,
  issueId: true,
  authorId: true,
  author: {
    select: {
      name: true,
      avatarUrl: true,
    },
  },
  body: true,
  editedAt: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.CommentSelect;

type SelectedCommentRow = Prisma.CommentGetPayload<{ select: typeof commentSelect }>;

function mapCommentRow(row: SelectedCommentRow): CommentRecord {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    issueId: row.issueId,
    authorId: row.authorId,
    authorName: row.author.name,
    authorAvatarUrl: row.author.avatarUrl,
    body: row.body,
    editedAt: row.editedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export class PrismaCommentRepository implements CommentRepository {
  constructor(private readonly resolvePrisma: () => PrismaClient = getPrismaClient) {}

  private get prisma(): PrismaClient {
    return this.resolvePrisma();
  }

  async resolveIssueScope(
    workspaceId: string,
    issueRef: string,
  ): Promise<CommentIssueScope | null> {
    if (UUID_REGEX.test(issueRef)) {
      return this.prisma.issue.findUnique({
        where: {
          id_workspaceId: {
            id: issueRef,
            workspaceId,
          },
        },
        select: {
          id: true,
          projectId: true,
          key: true,
          reporterId: true,
          assigneeId: true,
          archivedAt: true,
        },
      });
    }

    return this.prisma.issue.findUnique({
      where: {
        workspaceId_key: {
          workspaceId,
          key: issueRef.toUpperCase(),
        },
      },
      select: {
        id: true,
        projectId: true,
        key: true,
        reporterId: true,
        assigneeId: true,
        archivedAt: true,
      },
    });
  }

  async listByIssue(
    workspaceId: string,
    issueId: string,
    query: ListCommentsQuery,
  ): Promise<{ comments: CommentRecord[]; total: number }> {
    const where: Prisma.CommentWhereInput = { workspaceId, issueId };
    const skip = (query.page - 1) * query.limit;

    const [total, rows] = await this.prisma.$transaction([
      this.prisma.comment.count({ where }),
      this.prisma.comment.findMany({
        where,
        orderBy: { createdAt: query.sortOrder },
        skip,
        take: query.limit,
        select: commentSelect,
      }),
    ]);

    return {
      comments: rows.map(mapCommentRow),
      total,
    };
  }

  async findById(
    workspaceId: string,
    issueId: string,
    commentId: string,
  ): Promise<CommentRecord | null> {
    const row = await this.prisma.comment.findFirst({
      where: {
        id: commentId,
        workspaceId,
        issueId,
      },
      select: commentSelect,
    });

    return row ? mapCommentRow(row) : null;
  }

  async create(input: CreateCommentInput): Promise<CommentRecord> {
    return this.prisma.$transaction(async (tx) => {
      const created = await tx.comment.create({
        data: {
          workspaceId: input.workspaceId,
          issueId: input.issue.id,
          authorId: input.actorId,
          body: input.body,
        },
        select: commentSelect,
      });

      await tx.activity.create({
        data: {
          workspaceId: input.workspaceId,
          projectId: input.issue.projectId,
          issueId: input.issue.id,
          actorId: input.actorId,
          action: "COMMENT_ADDED",
          metadata: {
            key: input.issue.key,
            commentId: created.id,
          },
        },
      });

      const recipientIds = new Set<string>();
      if (input.issue.reporterId !== input.actorId) {
        recipientIds.add(input.issue.reporterId);
      }
      if (input.issue.assigneeId && input.issue.assigneeId !== input.actorId) {
        recipientIds.add(input.issue.assigneeId);
      }
      for (const recipientId of recipientIds) {
        await tx.notification.create({
          data: {
            workspaceId: input.workspaceId,
            userId: recipientId,
            type: "COMMENT_ADDED",
            title: `New comment on ${input.issue.key}`,
            body: `${created.author.name} commented on ${input.issue.key}.`,
            linkUrl: `/issues/${input.issue.key}`,
          },
        });
      }

      return mapCommentRow(created);
    });
  }

  async update(input: UpdateCommentInput): Promise<CommentRecord> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const updated = await tx.comment.update({
          where: { id: input.commentId },
          data: {
            body: input.body,
            editedAt: new Date(),
          },
          select: commentSelect,
        });

        await tx.activity.create({
          data: {
            workspaceId: input.workspaceId,
            projectId: input.issue.projectId,
            issueId: input.issue.id,
            actorId: input.actorId,
            action: "COMMENT_EDITED",
            metadata: {
              key: input.issue.key,
              commentId: updated.id,
            },
          },
        });

        return mapCommentRow(updated);
      });
    } catch (error) {
      if (isPrismaNotFoundError(error)) {
        throw new NotFoundError("Comment was not found on this issue");
      }
      throw error;
    }
  }

  async delete(input: DeleteCommentInput): Promise<void> {
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.comment.delete({
          where: { id: input.commentId },
        });

        await tx.activity.create({
          data: {
            workspaceId: input.workspaceId,
            projectId: input.issue.projectId,
            issueId: input.issue.id,
            actorId: input.actorId,
            action: "COMMENT_DELETED",
            metadata: {
              key: input.issue.key,
              commentId: input.commentId,
            },
          },
        });
      });
    } catch (error) {
      if (isPrismaNotFoundError(error)) {
        throw new NotFoundError("Comment was not found on this issue");
      }
      throw error;
    }
  }
}
