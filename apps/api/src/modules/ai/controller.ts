import type { NextFunction, Request, Response } from "express";
import { sendSuccess } from "../../utils/api-response.js";
import { getRequestId } from "../../utils/request-context.js";
import type { AiGatewayService } from "./service.js";
import type {
  CategorizeIssueBody,
  FindDuplicatesBody,
  GenerateIssueDraftBody,
  IssueEmbeddingParams,
  PrioritizeIssuesBody,
  ProjectAssistantBody,
  SummarizeDiscussionBody,
  SummarizeDiscussionParams,
  WorkspaceParams,
} from "./validator.js";

export class AiGatewayController {
  constructor(private readonly aiService: AiGatewayService) {}

  generateIssueDraft = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { workspaceId } = req.params as WorkspaceParams;
      const body = req.body as GenerateIssueDraftBody;
      const requestId = getRequestId(req);

      const result = await this.aiService.generateIssueDraft(workspaceId, body, requestId);
      sendSuccess(req, res, result);
    } catch (error) {
      next(error);
    }
  };

  categorizeIssue = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { workspaceId } = req.params as WorkspaceParams;
      const body = req.body as CategorizeIssueBody;
      const requestId = getRequestId(req);

      const result = await this.aiService.categorizeIssue(workspaceId, body, requestId);
      sendSuccess(req, res, result);
    } catch (error) {
      next(error);
    }
  };

  findDuplicates = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { workspaceId } = req.params as WorkspaceParams;
      const body = req.body as FindDuplicatesBody;
      const requestId = getRequestId(req);

      const result = await this.aiService.findDuplicateIssues(workspaceId, body, requestId);
      sendSuccess(req, res, result);
    } catch (error) {
      next(error);
    }
  };

  embedIssue = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { workspaceId, issueId } = req.params as IssueEmbeddingParams;
      const requestId = getRequestId(req);

      const result = await this.aiService.embedSingleIssue(workspaceId, issueId, requestId);
      sendSuccess(req, res, result);
    } catch (error) {
      next(error);
    }
  };

  summarizeDiscussion = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { workspaceId, issueId } = req.params as SummarizeDiscussionParams;
      const body = req.body as SummarizeDiscussionBody;
      const requestId = getRequestId(req);

      const result = await this.aiService.summarizeIssueDiscussion(
        workspaceId,
        issueId,
        body.mode,
        requestId,
      );
      sendSuccess(req, res, result);
    } catch (error) {
      next(error);
    }
  };

  askProjectAssistant = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { workspaceId } = req.params as WorkspaceParams;
      const body = req.body as ProjectAssistantBody;
      const requestId = getRequestId(req);

      const result = await this.aiService.askProjectAssistant(workspaceId, body, requestId);
      sendSuccess(req, res, result);
    } catch (error) {
      next(error);
    }
  };

  prioritizeIssues = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { workspaceId } = req.params as WorkspaceParams;
      const body = req.body as PrioritizeIssuesBody;
      const requestId = getRequestId(req);

      const result = await this.aiService.prioritizeIssues(workspaceId, body, requestId);
      sendSuccess(req, res, result);
    } catch (error) {
      next(error);
    }
  };
}
