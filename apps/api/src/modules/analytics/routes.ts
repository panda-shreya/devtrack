import { Router } from "express";
import { requireAuth } from "../../middleware/auth.js";
import { createRateLimiter } from "../../middleware/rate-limit.js";
import {
  authorize,
  PERMISSION_POLICIES,
  requireWorkspaceMember,
  type WorkspaceMembershipResolver,
} from "../../middleware/rbac.js";
import { validateRequest } from "../../middleware/validate.js";
import { NoopCacheStore, type CacheStore } from "../../utils/cache.js";
import type { AIServiceClient } from "../ai/client.js";
import type { IssueRepository } from "../issues/repository.js";
import type { ProjectRepository } from "../projects/repository.js";
import { AnalyticsController } from "./controller.js";
import type { AnalyticsRepository } from "./repository.js";
import { AnalyticsService } from "./service.js";
import {
  analyticsQuerySchema,
  weeklySummaryBodySchema,
  workspaceParamsSchema,
} from "./validator.js";

export function createAnalyticsRouter(
  analyticsRepository: AnalyticsRepository,
  membershipResolver: WorkspaceMembershipResolver,
  options: {
    projectRepository?: ProjectRepository;
    issueRepository?: IssueRepository;
    aiClient?: AIServiceClient;
    cacheStore?: CacheStore;
  } = {},
): Router {
  const router = Router({ mergeParams: true });
  const service = new AnalyticsService(
    analyticsRepository,
    options.projectRepository,
    options.issueRepository,
    options.aiClient,
    options.cacheStore ?? new NoopCacheStore(),
  );
  const controller = new AnalyticsController(service);

  router.use(
    requireAuth,
    validateRequest({ params: workspaceParamsSchema }),
    requireWorkspaceMember(membershipResolver),
  );

  router.get(
    "/",
    authorize(PERMISSION_POLICIES.ACCESS_WORKSPACE),
    validateRequest({ query: analyticsQuerySchema }),
    controller.getWorkspaceAnalytics,
  );

  router.post(
    "/weekly-summary",
    authorize(PERMISSION_POLICIES.ACCESS_WORKSPACE),
    createRateLimiter({ windowMs: 60_000, max: 30 }),
    validateRequest({ body: weeklySummaryBodySchema }),
    controller.generateWeeklySummary,
  );

  return router;
}
