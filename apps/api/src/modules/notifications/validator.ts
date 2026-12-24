import { z } from "zod";
import { booleanQueryFlagSchema } from "../../utils/validation-schemas.js";

export const notificationIdParamsSchema = z.object({
  notificationId: z.string().uuid(),
});

export const workspaceNotificationParamsSchema = z.object({
  workspaceId: z.string().uuid(),
  notificationId: z.string().uuid(),
});

export const listNotificationsQuerySchema = z.object({
  workspaceId: z.string().uuid().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  unreadOnly: booleanQueryFlagSchema,
});

export const scanDeadlinesBodySchema = z.object({
  withinHours: z.coerce.number().int().min(1).max(168).default(48),
});

export const markAllReadBodySchema = z.object({
  workspaceId: z.string().uuid().optional(),
});

export type NotificationIdParams = z.infer<typeof notificationIdParamsSchema>;
export type WorkspaceNotificationParams = z.infer<typeof workspaceNotificationParamsSchema>;
export type ListNotificationsQuery = z.infer<typeof listNotificationsQuerySchema>;
export type ScanDeadlinesBody = z.infer<typeof scanDeadlinesBodySchema>;
export type MarkAllReadBody = z.infer<typeof markAllReadBodySchema>;
