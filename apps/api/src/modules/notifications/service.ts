import type { WorkspaceMembershipResolver } from "../../middleware/rbac.js";
import { NoopRealtimeEventBus, type RealtimeEventBus } from "../../sockets/realtime-bus.js";
import type { PaginationMeta } from "../../utils/api-response.js";
import { buildPaginationMeta } from "../../utils/prisma-helpers.js";
import type { NotificationRecord, NotificationRepository } from "./repository.js";
import type { ListNotificationsQuery } from "./validator.js";

export interface NotificationsListResponse {
  items: NotificationRecord[];
  unreadCount: number;
  pagination: PaginationMeta;
}

export class NotificationService {
  constructor(
    private readonly notificationRepository: NotificationRepository,
    private readonly membershipResolver: WorkspaceMembershipResolver,
    private readonly realtimeBus: RealtimeEventBus = new NoopRealtimeEventBus(),
  ) {}

  async listForUser(
    userId: string,
    query: ListNotificationsQuery,
  ): Promise<NotificationsListResponse> {
    if (query.workspaceId) {
      await this.membershipResolver.verifyMembership(query.workspaceId, userId);
    }

    const { notifications, total, unreadCount } = await this.notificationRepository.listForUser(
      userId,
      query,
    );

    return {
      items: notifications,
      unreadCount,
      pagination: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  async markRead(
    userId: string,
    notificationId: string,
    workspaceId?: string,
  ): Promise<NotificationRecord> {
    if (workspaceId) {
      await this.membershipResolver.verifyMembership(workspaceId, userId);
    }

    return this.notificationRepository.markRead(userId, notificationId, workspaceId);
  }

  async markAllRead(userId: string, workspaceId?: string): Promise<{ updatedCount: number }> {
    if (workspaceId) {
      await this.membershipResolver.verifyMembership(workspaceId, userId);
    }

    const updatedCount = await this.notificationRepository.markAllRead(userId, workspaceId);
    return { updatedCount };
  }

  async scanUpcomingDeadlines(
    workspaceId: string,
    actorId: string,
    withinHours: number,
  ): Promise<{ createdCount: number; notifications: NotificationRecord[] }> {
    await this.membershipResolver.verifyMembership(workspaceId, actorId);
    const notifications = await this.notificationRepository.scanUpcomingDeadlines(
      workspaceId,
      withinHours,
    );
    const nowIso = new Date().toISOString();
    for (const n of notifications) {
      this.realtimeBus.emitNotification({
        workspaceId,
        userIds: [n.userId],
        type: n.type,
        title: n.title,
        body: n.body,
        timestamp: nowIso,
      });
    }
    return {
      createdCount: notifications.length,
      notifications,
    };
  }
}
