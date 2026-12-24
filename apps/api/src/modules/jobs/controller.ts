import { createHash } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import type { JobQueueService } from "../../jobs/job-service.js";
import { QUEUE_NAMES, type QueueName } from "../../jobs/queue-definitions.js";
import { getActorId } from "../../middleware/actor-context.js";
import { sendSuccess } from "../../utils/api-response.js";
import { NotFoundError } from "../../utils/errors.js";
import { getRequestId } from "../../utils/request-context.js";
import type { IssueRepository } from "../issues/repository.js";
import type { ProjectRepository } from "../projects/repository.js";

function currentIsoWeekKey(): string {
  const now = new Date();
  const utc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const day = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((utc.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
  return `${utc.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

export class JobsController {
  constructor(
    private readonly jobQueue: JobQueueService,
    private readonly projectRepository: ProjectRepository,
    private readonly issueRepository: IssueRepository,
  ) {}

  listJobs = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { workspaceId } = req.params as { workspaceId: string };
      const [jobs, deadLetters] = await Promise.all([
        this.jobQueue.listWorkspaceJobs(workspaceId, 25),
        this.jobQueue.listDeadLetterJobs(workspaceId, 25),
      ]);
      sendSuccess(req, res, { jobs, deadLetters });
    } catch (error) {
      next(error);
    }
  };

  getJob = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { workspaceId, queueName, jobId } = req.params as {
        workspaceId: string;
        queueName: QueueName;
        jobId: string;
      };
      const job = await this.jobQueue.getWorkspaceJob(workspaceId, queueName, jobId);
      sendSuccess(req, res, job);
    } catch (error) {
      next(error);
    }
  };

  enqueueAiAnalysis = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { workspaceId } = req.params as { workspaceId: string };
      const actorId = getActorId(res);
      const requestId = getRequestId(req);
      const body = req.body as {
        projectId?: string;
        description: string;
        additionalContext?: string;
        idempotencyKey?: string;
      };

      if (body.projectId) {
        const project = await this.projectRepository.findById(workspaceId, body.projectId);
        if (!project) {
          throw new NotFoundError("Project was not found in this workspace");
        }
      }

      const key =
        body.idempotencyKey ??
        `analyze_${workspaceId}_${createHash("sha256").update(body.description).digest("hex").slice(0, 16)}`;

      const job = await this.jobQueue.enqueue(
        QUEUE_NAMES.AI_ISSUE_ANALYSIS,
        {
          workspaceId,
          actorId,
          requestId,
          ...(body.projectId ? { projectId: body.projectId } : {}),
          description: body.description,
          ...(body.additionalContext ? { additionalContext: body.additionalContext } : {}),
        },
        { idempotencyKey: key },
      );

      res.status(202).json({
        success: true,
        data: job,
        meta: { requestId, timestamp: new Date().toISOString() },
      });
    } catch (error) {
      next(error);
    }
  };

  enqueueDiscussionSummary = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const { workspaceId } = req.params as { workspaceId: string };
      const actorId = getActorId(res);
      const requestId = getRequestId(req);
      const body = req.body as {
        issueRef: string;
        mode: "auto" | "llm" | "heuristic";
        idempotencyKey?: string;
      };

      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        body.issueRef,
      );
      const issue = isUuid
        ? await this.issueRepository.findById(workspaceId, body.issueRef)
        : await this.issueRepository.findByKey(workspaceId, body.issueRef.toUpperCase());

      if (!issue) {
        throw new NotFoundError("Issue was not found in this workspace");
      }

      const job = await this.jobQueue.enqueue(
        QUEUE_NAMES.DISCUSSION_SUMMARIZATION,
        {
          workspaceId,
          issueRef: issue.id,
          actorId,
          requestId,
          mode: body.mode,
        },
        body.idempotencyKey ? { idempotencyKey: body.idempotencyKey } : {},
      );

      res.status(202).json({
        success: true,
        data: job,
        meta: { requestId, timestamp: new Date().toISOString() },
      });
    } catch (error) {
      next(error);
    }
  };

  enqueueIssueEmbedding = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const { workspaceId, issueId } = req.params as { workspaceId: string; issueId: string };
      const requestId = getRequestId(req);
      const issue = await this.issueRepository.findById(workspaceId, issueId);
      if (!issue) {
        throw new NotFoundError("Issue was not found in this workspace");
      }

      const contentHash = createHash("sha256")
        .update(`${issue.title}\n\n${issue.description}`)
        .digest("hex")
        .slice(0, 16);

      const job = await this.jobQueue.enqueue(
        QUEUE_NAMES.EMBEDDING_GENERATION,
        {
          workspaceId,
          issueId: issue.id,
          requestId,
          trigger: "manual",
          contentHash,
        },
        { idempotencyKey: `embed_${workspaceId}_${issue.id}_${contentHash}` },
      );

      res.status(202).json({
        success: true,
        data: job,
        meta: { requestId, timestamp: new Date().toISOString() },
      });
    } catch (error) {
      next(error);
    }
  };

  enqueueDeadlineNotifications = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const { workspaceId } = req.params as { workspaceId: string };
      const actorId = getActorId(res);
      const requestId = getRequestId(req);
      const { withinHours } = req.body as { withinHours: number };
      const hourBucket = new Date().toISOString().slice(0, 13);

      const job = await this.jobQueue.enqueue(
        QUEUE_NAMES.NOTIFICATION_DELIVERY,
        {
          workspaceId,
          actorId,
          requestId,
          withinHours,
        },
        { idempotencyKey: `notif_${workspaceId}_${withinHours}_${hourBucket}` },
      );

      res.status(202).json({
        success: true,
        data: job,
        meta: { requestId, timestamp: new Date().toISOString() },
      });
    } catch (error) {
      next(error);
    }
  };

  enqueueWeeklySummary = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { workspaceId } = req.params as { workspaceId: string };
      const actorId = getActorId(res);
      const requestId = getRequestId(req);
      const body = req.body as { projectId?: string; weekKey?: string };

      if (body.projectId) {
        const project = await this.projectRepository.findById(workspaceId, body.projectId);
        if (!project) {
          throw new NotFoundError("Project was not found in this workspace");
        }
      }

      const weekKey = body.weekKey ?? currentIsoWeekKey();
      const job = await this.jobQueue.enqueue(
        QUEUE_NAMES.WEEKLY_SUMMARIES,
        {
          workspaceId,
          actorId,
          requestId,
          ...(body.projectId ? { projectId: body.projectId } : {}),
          weekKey,
        },
        { idempotencyKey: `weekly_${workspaceId}_${body.projectId ?? "all"}_${weekKey}` },
      );

      res.status(202).json({
        success: true,
        data: job,
        meta: { requestId, timestamp: new Date().toISOString() },
      });
    } catch (error) {
      next(error);
    }
  };
}
