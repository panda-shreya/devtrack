import type { Prisma, PrismaClient } from "@prisma/client";
import { getPrismaClient } from "../../config/prisma.js";
import { NotFoundError } from "../../utils/errors.js";
import type { ListNotificationsQuery } from "./validator.js";

export type NotificationType =
  | "ISSUE_ASSIGNED"
  | "ISSUE_STATUS_CHANGED"
  | "COMMENT_ADDED"
  | "WORKSPACE_INVITATION"
  | "DEADLINE_APPROACHING";

export interface NotificationRecord {
  id: string;
  workspaceId: string;
  userId: string;
  type: string;
  title: string;
  body: string;
  linkUrl: string | null;
  isRead: boolean;
  readAt: Date | null;
  createdAt: Date;
}

export interface CreateNotificationInput {
  workspaceId: string;
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  linkUrl?: string | null;
}

export interface NotificationRepository {
  listForUser(
    userId: string,
    query: ListNotificationsQuery,
  ): Promise<{ notifications: NotificationRecord[]; total: number; unreadCount: number }>;
  markRead(
    userId: string,
    notificationId: string,
    workspaceId?: string,
  ): Promise<NotificationRecord>;
  markAllRead(userId: string, workspaceId?: string): Promise<number>;
  scanUpcomingDeadlines(workspaceId: string, withinHours: number): Promise<NotificationRecord[]>;
}

const notificationSelect = {
  id: true,
  workspaceId: true,
  userId: true,
  type: true,
  title: true,
  body: true,
  linkUrl: true,
  isRead: true,
  readAt: true,
  createdAt: true,
} satisfies Prisma.NotificationSelect;

export class PrismaNotificationRepository implements NotificationRepository {
  constructor(private readonly resolvePrisma: () => PrismaClient = getPrismaClient) {}

  private get prisma(): PrismaClient {
    return this.resolvePrisma();
  }

  async listForUser(
    userId: string,
    query: ListNotificationsQuery,
  ): Promise<{ notifications: NotificationRecord[]; total: number; unreadCount: number }> {
    const baseWhere: Prisma.NotificationWhereInput = {
      userId,
      ...(query.workspaceId !== undefined ? { workspaceId: query.workspaceId } : {}),
    };
    const filteredWhere: Prisma.NotificationWhereInput = {
      ...baseWhere,
      ...(query.unreadOnly ? { isRead: false } : {}),
    };
    const skip = (query.page - 1) * query.limit;

    const [total, unreadCount, notifications] = await this.prisma.$transaction([
      this.prisma.notification.count({ where: filteredWhere }),
      this.prisma.notification.count({ where: { ...baseWhere, isRead: false } }),
      this.prisma.notification.findMany({
        where: filteredWhere,
        orderBy: { createdAt: "desc" },
        skip,
        take: query.limit,
        select: notificationSelect,
      }),
    ]);

    return { notifications, total, unreadCount };
  }

  async markRead(
    userId: string,
    notificationId: string,
    workspaceId?: string,
  ): Promise<NotificationRecord> {
    const existing = await this.prisma.notification.findFirst({
      where: {
        id: notificationId,
        userId,
        ...(workspaceId !== undefined ? { workspaceId } : {}),
      },
      select: notificationSelect,
    });

    if (!existing) {
      throw new NotFoundError("Notification was not found");
    }

    if (existing.isRead) {
      return existing;
    }

    return this.prisma.notification.update({
      where: { id: existing.id },
      data: {
        isRead: true,
        readAt: new Date(),
      },
      select: notificationSelect,
    });
  }

  async markAllRead(userId: string, workspaceId?: string): Promise<number> {
    const result = await this.prisma.notification.updateMany({
      where: {
        userId,
        isRead: false,
        ...(workspaceId !== undefined ? { workspaceId } : {}),
      },
      data: {
        isRead: true,
        readAt: new Date(),
      },
    });
    return result.count;
  }

  async scanUpcomingDeadlines(
    workspaceId: string,
    withinHours: number,
  ): Promise<NotificationRecord[]> {
    const now = new Date();
    const horizon = new Date(now.getTime() + withinHours * 60 * 60 * 1000);
    const dedupeCutoff = new Date(now.getTime() - 24 * 60 * 60 * 1000);

    const candidateIssues = await this.prisma.issue.findMany({
      where: {
        workspaceId,
        archivedAt: null,
        status: { not: "DONE" },
        assigneeId: { not: null },
        dueDate: {
          gte: now,
          lte: horizon,
        },
      },
      select: {
        id: true,
        key: true,
        title: true,
        dueDate: true,
        assigneeId: true,
      },
    });

    if (candidateIssues.length === 0) return [];

    const recentDeadlineAlerts = await this.prisma.notification.findMany({
      where: {
        workspaceId,
        type: "DEADLINE_APPROACHING",
        createdAt: { gte: dedupeCutoff },
      },
      select: {
        userId: true,
        linkUrl: true,
      },
    });

    const seenKeys = new Set(
      recentDeadlineAlerts.map((item) => `${item.userId}:${item.linkUrl ?? ""}`),
    );

    const created: NotificationRecord[] = [];
    await this.prisma.$transaction(async (tx) => {
      for (const issue of candidateIssues) {
        if (!issue.assigneeId || !issue.dueDate) continue;
        const linkUrl = `/issues/${issue.key}`;
        const dedupeKey = `${issue.assigneeId}:${linkUrl}`;
        if (seenKeys.has(dedupeKey)) continue;

        seenKeys.add(dedupeKey);
        const hoursLeft = Math.max(
          1,
          Math.round((issue.dueDate.getTime() - now.getTime()) / (60 * 60 * 1000)),
        );
        const row = await tx.notification.create({
          data: {
            workspaceId,
            userId: issue.assigneeId,
            type: "DEADLINE_APPROACHING",
            title: `Deadline approaching: ${issue.key}`,
            body: `${issue.key} ("${issue.title}") is due in ${hoursLeft}h.`,
            linkUrl,
          },
          select: notificationSelect,
        });
        created.push(row);
      }
    });

    return created;
  }
}
