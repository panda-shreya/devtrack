import { apiClient } from "../api-client";
import type { ApiSuccessEnvelope, NotificationDto, NotificationsListDto } from "../types";

export interface ListNotificationsParams {
  workspaceId?: string;
  page?: number;
  limit?: number;
  unreadOnly?: boolean;
}

export async function listNotifications(
  params: ListNotificationsParams = {},
): Promise<NotificationsListDto> {
  const res = await apiClient.get<ApiSuccessEnvelope<NotificationsListDto>>("/notifications", {
    params: {
      ...(params.workspaceId ? { workspaceId: params.workspaceId } : {}),
      ...(params.page ? { page: params.page } : {}),
      ...(params.limit ? { limit: params.limit } : {}),
      ...(params.unreadOnly ? { unreadOnly: "true" } : {}),
    },
  });
  return res.data.data;
}

export async function markNotificationRead(notificationId: string): Promise<NotificationDto> {
  const res = await apiClient.patch<ApiSuccessEnvelope<NotificationDto>>(
    `/notifications/${notificationId}/read`,
  );
  return res.data.data;
}

export async function markAllNotificationsRead(
  workspaceId?: string,
): Promise<{ updatedCount: number }> {
  const res = await apiClient.post<ApiSuccessEnvelope<{ updatedCount: number }>>(
    "/notifications/read-all",
    workspaceId ? { workspaceId } : {},
  );
  return res.data.data;
}

export async function scanWorkspaceDeadlines(
  workspaceId: string,
  withinHours = 48,
): Promise<{ createdCount: number; notifications: NotificationDto[] }> {
  const res = await apiClient.post<
    ApiSuccessEnvelope<{ createdCount: number; notifications: NotificationDto[] }>
  >(`/workspaces/${workspaceId}/notifications/scan-deadlines`, { withinHours });
  return res.data.data;
}
