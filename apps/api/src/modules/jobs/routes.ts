import { Router } from "express";
import type { JobQueueService } from "../../jobs/job-service.js";
import { requireAuth } from "../../middleware/auth.js";
import {
  authorize,
  PERMISSION_POLICIES,
  requireWorkspaceMember,
  type WorkspaceMembershipResolver,
} from "../../middleware/rbac.js";
import { validateRequest } from "../../middleware/validate.js";
import type { IssueRepository } from "../issues/repository.js";
import type { ProjectRepository } from "../projects/repository.js";
import { JobsController } from "./controller.js";
import {
  enqueueAiAnalysisBodySchema,
  enqueueDeadlineScanBodySchema,
  enqueueIssueEmbedParamsSchema,
  enqueueSummarizeBodySchema,
  enqueueWeeklyReportBodySchema,
  jobLookupParamsSchema,
  workspaceParamsSchema,
} from "./validator.js";

export function createJobsRouter(
  jobQueue: JobQueueService,
  projectRepository: ProjectRepository,
  issueRepository: IssueRepository,
  membershipResolver: WorkspaceMembershipResolver,
): Router {
  const router = Router({ mergeParams: true });
  const controller = new JobsController(jobQueue, projectRepository, issueRepository);

  router.use(
    requireAuth,
    validateRequest({ params: workspaceParamsSchema }),
    requireWorkspaceMember(membershipResolver),
  );

  router.get("/", authorize(PERMISSION_POLICIES.ACCESS_WORKSPACE), controller.listJobs);

  router.get(
    "/:queueName/:jobId",
    authorize(PERMISSION_POLICIES.ACCESS_WORKSPACE),
    validateRequest({ params: jobLookupParamsSchema }),
    controller.getJob,
  );

  router.post(
    "/ai/analyze",
    authorize(PERMISSION_POLICIES.CREATE_ISSUE),
    validateRequest({ body: enqueueAiAnalysisBodySchema }),
    controller.enqueueAiAnalysis,
  );

  router.post(
    "/ai/summarize",
    authorize(PERMISSION_POLICIES.ACCESS_WORKSPACE),
    validateRequest({ body: enqueueSummarizeBodySchema }),
    controller.enqueueDiscussionSummary,
  );

  router.post(
    "/embeddings/issue/:issueId",
    authorize(PERMISSION_POLICIES.CREATE_ISSUE),
    validateRequest({ params: enqueueIssueEmbedParamsSchema }),
    controller.enqueueIssueEmbedding,
  );

  router.post(
    "/notifications/deadlines",
    authorize(PERMISSION_POLICIES.CREATE_PROJECT),
    validateRequest({ body: enqueueDeadlineScanBodySchema }),
    controller.enqueueDeadlineNotifications,
  );

  router.post(
    "/reports/weekly",
    authorize(PERMISSION_POLICIES.ACCESS_WORKSPACE),
    validateRequest({ body: enqueueWeeklyReportBodySchema }),
    controller.enqueueWeeklySummary,
  );

  return router;
}
