import type { NextFunction, Request, Response } from "express";
import { getActorId, getValidatedQuery } from "../../middleware/actor-context.js";
import { getWorkspaceRole } from "../../middleware/rbac.js";
import { sendCreated, sendPaginated, sendSuccess } from "../../utils/api-response.js";
import type { CommentService } from "./service.js";
import type { CommentBody, CommentParams, IssueRefParams, ListCommentsQuery } from "./validator.js";

export class CommentController {
  constructor(private readonly commentService: CommentService) {}

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { workspaceId, issueId } = req.params as IssueRefParams;
      const query = getValidatedQuery<ListCommentsQuery>(res);
      const result = await this.commentService.listComments(workspaceId, issueId, query);
      sendPaginated(req, res, result.comments, result.pagination);
    } catch (error) {
      next(error);
    }
  };

  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { workspaceId, issueId } = req.params as IssueRefParams;
      const actorId = getActorId(res);
      const body = req.body as CommentBody;
      const comment = await this.commentService.createComment(workspaceId, issueId, actorId, body);
      sendCreated(req, res, comment);
    } catch (error) {
      next(error);
    }
  };

  update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { workspaceId, issueId, commentId } = req.params as CommentParams;
      const actorId = getActorId(res);
      const body = req.body as CommentBody;
      const comment = await this.commentService.updateComment(
        workspaceId,
        issueId,
        commentId,
        actorId,
        body,
      );
      sendSuccess(req, res, comment);
    } catch (error) {
      next(error);
    }
  };

  remove = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { workspaceId, issueId, commentId } = req.params as CommentParams;
      const actorId = getActorId(res);
      const actorRole = getWorkspaceRole(res);
      await this.commentService.deleteComment(workspaceId, issueId, commentId, actorId, actorRole);
      sendSuccess(req, res, { id: commentId, deleted: true });
    } catch (error) {
      next(error);
    }
  };
}
