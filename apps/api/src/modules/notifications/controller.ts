import type { NextFunction, Request, Response } from "express";
import { getActorId, getValidatedQuery } from "../../middleware/actor-context.js";
import { sendSuccess } from "../../utils/api-response.js";
import type { WorkspaceParams } from "../../utils/validation-schemas.js";
import type { NotificationService } from "./service.js";
import type {
  ListNotificationsQuery,
  MarkAllReadBody,
  NotificationIdParams,
  ScanDeadlinesBody,
  WorkspaceNotificationParams,
} from "./validator.js";

export class NotificationController {
  constructor(private readonly notificationService: NotificationService) {}

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const actorId = getActorId(res);
      const query = getValidatedQuery<ListNotificationsQuery>(res);
      const workspaceId =
        typeof req.params.workspaceId === "string" ? req.params.workspaceId : query.workspaceId;

      const result = await this.notificationService.listForUser(actorId, {
        ...query,
        ...(workspaceId ? { workspaceId } : {}),
      });
      sendSuccess(req, res, result);
    } catch (error) {
      next(error);
    }
  };

  markRead = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const actorId = getActorId(res);
      const params = req.params as NotificationIdParams | WorkspaceNotificationParams;
      const workspaceId = "workspaceId" in params ? params.workspaceId : undefined;
      const updated = await this.notificationService.markRead(
        actorId,
        params.notificationId,
        workspaceId,
      );
      sendSuccess(req, res, updated);
    } catch (error) {
      next(error);
    }
  };

  markAllRead = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const actorId = getActorId(res);
      const body = (req.body ?? {}) as MarkAllReadBody;
      const workspaceId =
        typeof req.params.workspaceId === "string" ? req.params.workspaceId : body.workspaceId;
      const result = await this.notificationService.markAllRead(actorId, workspaceId);
      sendSuccess(req, res, result);
    } catch (error) {
      next(error);
    }
  };

  scanDeadlines = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { workspaceId } = req.params as WorkspaceParams;
      const actorId = getActorId(res);
      const body = req.body as ScanDeadlinesBody;
      const result = await this.notificationService.scanUpcomingDeadlines(
        workspaceId,
        actorId,
        body.withinHours,
      );
      sendSuccess(req, res, result);
    } catch (error) {
      next(error);
    }
  };
}
