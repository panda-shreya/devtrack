import type { NextFunction, Request, Response } from "express";
import { getActorId, getValidatedQuery } from "../../middleware/actor-context.js";
import { sendCreated, sendPaginated, sendSuccess } from "../../utils/api-response.js";
import type { IssueService } from "./service.js";
import type {
  CreateIssueBody,
  IssueParams,
  IssueRefParams,
  ListIssuesQuery,
  UpdateIssueBody,
  WorkspaceParams,
} from "./validator.js";

export class IssueController {
  constructor(private readonly issueService: IssueService) {}

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { workspaceId } = req.params as WorkspaceParams;
      const actorId = getActorId(res);
      const query = getValidatedQuery<ListIssuesQuery>(res);
      const result = await this.issueService.listIssues(workspaceId, actorId, query);
      sendPaginated(req, res, result.issues, result.pagination);
    } catch (error) {
      next(error);
    }
  };

  getById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { workspaceId, issueId } = req.params as IssueRefParams;
      const actorId = getActorId(res);
      const issue = await this.issueService.getIssueByRef(workspaceId, issueId, actorId);
      sendSuccess(req, res, issue);
    } catch (error) {
      next(error);
    }
  };

  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { workspaceId } = req.params as WorkspaceParams;
      const actorId = getActorId(res);
      const body = req.body as CreateIssueBody;
      const issue = await this.issueService.createIssue(workspaceId, actorId, body);
      sendCreated(req, res, issue);
    } catch (error) {
      next(error);
    }
  };

  update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { workspaceId, issueId } = req.params as IssueParams;
      const actorId = getActorId(res);
      const body = req.body as UpdateIssueBody;
      const issue = await this.issueService.updateIssue(workspaceId, issueId, actorId, body);
      sendSuccess(req, res, issue);
    } catch (error) {
      next(error);
    }
  };

  archive = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { workspaceId, issueId } = req.params as IssueParams;
      const actorId = getActorId(res);
      const issue = await this.issueService.archiveIssue(workspaceId, issueId, actorId);
      sendSuccess(req, res, issue);
    } catch (error) {
      next(error);
    }
  };

  restore = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { workspaceId, issueId } = req.params as IssueParams;
      const actorId = getActorId(res);
      const issue = await this.issueService.restoreIssue(workspaceId, issueId, actorId);
      sendSuccess(req, res, issue);
    } catch (error) {
      next(error);
    }
  };

  listActivities = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { workspaceId, issueId } = req.params as IssueRefParams;
      const actorId = getActorId(res);
      const activities = await this.issueService.listActivities(workspaceId, issueId, actorId);
      sendSuccess(req, res, activities);
    } catch (error) {
      next(error);
    }
  };

  listLabels = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { workspaceId } = req.params as WorkspaceParams;
      const actorId = getActorId(res);
      const result = await this.issueService.listWorkspaceLabelsWithCacheStatus(
        workspaceId,
        actorId,
      );
      res.setHeader("X-Cache", result.cacheStatus);
      sendSuccess(req, res, result.labels);
    } catch (error) {
      next(error);
    }
  };
}
