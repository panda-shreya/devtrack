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
import { NoopRealtimeEventBus, type RealtimeEventBus } from "../../sockets/realtime-bus.js";
import { NoopCacheStore, type CacheStore } from "../../utils/cache.js";
import { IssueController } from "./controller.js";
import type { IssueRepository } from "./repository.js";
import { IssueService } from "./service.js";
import {
  createIssueBodySchema,
  issueParamsSchema,
  issueRefParamsSchema,
  listIssuesQuerySchema,
  updateIssueBodySchema,
  workspaceParamsSchema,
} from "./validator.js";

export function createIssueRouter(
  issueRepository: IssueRepository,
  membershipResolver: WorkspaceMembershipResolver,
  cacheStore: CacheStore = new NoopCacheStore(),
  jobQueue?: JobQueueService,
  realtimeBus: RealtimeEventBus = new NoopRealtimeEventBus(),
): Router {
  const router = Router({ mergeParams: true });
  const service = new IssueService(issueRepository, cacheStore, jobQueue, realtimeBus);
  const controller = new IssueController(service);

  router.use(
    requireAuth,
    validateRequest({ params: workspaceParamsSchema }),
    requireWorkspaceMember(membershipResolver),
  );

  router.get(
    "/",
    authorize(PERMISSION_POLICIES.ACCESS_WORKSPACE),
    validateRequest({ query: listIssuesQuerySchema }),
    controller.list,
  );

  router.get("/labels", authorize(PERMISSION_POLICIES.ACCESS_WORKSPACE), controller.listLabels);

  router.post(
    "/",
    authorize(PERMISSION_POLICIES.CREATE_ISSUE),
    validateRequest({ body: createIssueBodySchema }),
    controller.create,
  );

  router.get(
    "/:issueId",
    authorize(PERMISSION_POLICIES.ACCESS_WORKSPACE),
    validateRequest({ params: issueRefParamsSchema }),
    controller.getById,
  );

  router.get(
    "/:issueId/activities",
    authorize(PERMISSION_POLICIES.ACCESS_WORKSPACE),
    validateRequest({ params: issueRefParamsSchema }),
    controller.listActivities,
  );

  router.patch(
    "/:issueId",
    authorize(PERMISSION_POLICIES.ACCESS_WORKSPACE),
    validateRequest({ params: issueParamsSchema, body: updateIssueBodySchema }),
    controller.update,
  );

  router.delete(
    "/:issueId",
    authorize(PERMISSION_POLICIES.ARCHIVE_ISSUE),
    validateRequest({ params: issueParamsSchema }),
    controller.archive,
  );

  router.post(
    "/:issueId/restore",
    authorize(PERMISSION_POLICIES.ARCHIVE_ISSUE),
    validateRequest({ params: issueParamsSchema }),
    controller.restore,
  );

  return router;
}
