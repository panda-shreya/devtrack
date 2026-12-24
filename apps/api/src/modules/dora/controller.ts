import type { NextFunction, Request, Response } from "express";
import { getActorId } from "../../middleware/actor-context.js";
import { sendSuccess } from "../../utils/api-response.js";
import { verifyGithubWebhookSignature, type DoraService } from "./service.js";
import type {
  DoraQuery,
  GithubWebhookBody,
  RecordDeploymentBody,
  RecoverDeploymentBody,
  RecoverDeploymentParams,
  WorkspaceParams,
} from "./validator.js";

export class DoraController {
  constructor(
    private readonly doraService: DoraService,
    private readonly githubWebhookSecret?: string,
  ) {}

  getDoraReport = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { workspaceId } = req.params as WorkspaceParams;
      const query = (res.locals.validatedQuery ?? req.query) as DoraQuery;

      const result = await this.doraService.getDoraReport(workspaceId, {
        range: query.range ?? "30d",
        projectId: query.projectId,
        environment: query.environment,
      });
      res.setHeader("X-Cache", result.cacheStatus);
      sendSuccess(req, res, result.report);
    } catch (error) {
      next(error);
    }
  };

  recordDeployment = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { workspaceId } = req.params as WorkspaceParams;
      const body = req.body as RecordDeploymentBody;
      const actorId = getActorId(res);

      const created = await this.doraService.recordDeployment({
        workspaceId,
        projectId: body.projectId,
        actorId,
        environment: body.environment,
        commitSha: body.commitSha,
        versionTag: body.versionTag,
        status: body.status,
        source: body.source,
        deployedAt: body.deployedAt,
        commitTimestamp: body.commitTimestamp,
        recoveredAt: body.recoveredAt,
      });

      sendSuccess(req, res, created, 201);
    } catch (error) {
      next(error);
    }
  };

  markRecovered = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { workspaceId, deploymentId } = req.params as RecoverDeploymentParams;
      const body = req.body as RecoverDeploymentBody;
      const actorId = getActorId(res);

      const updated = await this.doraService.markDeploymentRecovered(
        workspaceId,
        deploymentId,
        actorId,
        body.recoveredAt,
      );

      sendSuccess(req, res, updated);
    } catch (error) {
      next(error);
    }
  };

  ingestGithubWebhook = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const rawReq = req as Request & { rawBody?: Buffer };
      const rawPayload = rawReq.rawBody ?? Buffer.from(JSON.stringify(req.body ?? {}), "utf8");
      const signature = req.header("x-hub-signature-256") ?? undefined;

      verifyGithubWebhookSignature(rawPayload, signature, this.githubWebhookSecret);

      const { workspaceId } = req.params as WorkspaceParams;
      const body = req.body as GithubWebhookBody;

      const created = await this.doraService.ingestGithubWebhook({
        workspaceId,
        projectKey: body.projectKey,
        environment: body.environment,
        commitSha: body.commitSha,
        versionTag: body.versionTag,
        status: body.status,
        deployedAt: body.deployedAt,
        commitTimestamp: body.commitTimestamp,
        recoveredAt: body.recoveredAt,
      });

      sendSuccess(req, res, created, 201);
    } catch (error) {
      next(error);
    }
  };
}
