import type { NextFunction, Request, Response } from "express";
import { getValidatedQuery } from "../../middleware/actor-context.js";
import { sendPaginated } from "../../utils/api-response.js";
import type { ActivityService } from "./service.js";
import type { ListWorkspaceActivitiesQuery, WorkspaceParams } from "./validator.js";

export class ActivityController {
  constructor(private readonly activityService: ActivityService) {}

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { workspaceId } = req.params as WorkspaceParams;
      const query = getValidatedQuery<ListWorkspaceActivitiesQuery>(res);
      const result = await this.activityService.listWorkspaceActivities(workspaceId, query);
      sendPaginated(req, res, result.activities, result.pagination);
    } catch (error) {
      next(error);
    }
  };
}
