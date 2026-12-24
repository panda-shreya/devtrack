import type { NextFunction, Request, Response } from "express";
import { sendSuccess } from "../../utils/api-response.js";
import { getRequestId } from "../../utils/request-context.js";
import type { AnalyticsService } from "./service.js";
import type { AnalyticsQuery, WeeklySummaryBody, WorkspaceParams } from "./validator.js";

export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  getWorkspaceAnalytics = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const { workspaceId } = req.params as WorkspaceParams;
      const query = (res.locals.validatedQuery ?? req.query) as AnalyticsQuery;
      const result = await this.analyticsService.getWorkspaceAnalytics(workspaceId, {
        range: query.range ?? "30d",
        projectId: query.projectId,
      });
      res.setHeader("X-Cache", result.cacheStatus);
      sendSuccess(req, res, result.report);
    } catch (error) {
      next(error);
    }
  };

  generateWeeklySummary = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const { workspaceId } = req.params as WorkspaceParams;
      const body = req.body as WeeklySummaryBody;
      const requestId = getRequestId(req);

      const summary = await this.analyticsService.generateWeeklySummary(
        workspaceId,
        {
          range: body.range,
          projectId: body.projectId,
          mode: body.mode,
        },
        requestId,
      );
      sendSuccess(req, res, summary);
    } catch (error) {
      next(error);
    }
  };
}
