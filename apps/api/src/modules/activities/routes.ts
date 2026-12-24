import { Router } from "express";
import { requireAuth } from "../../middleware/auth.js";
import {
  authorize,
  PERMISSION_POLICIES,
  requireWorkspaceMember,
  type WorkspaceMembershipResolver,
} from "../../middleware/rbac.js";
import { validateRequest } from "../../middleware/validate.js";
import { ActivityController } from "./controller.js";
import type { ActivityRepository } from "./repository.js";
import { ActivityService } from "./service.js";
import { listWorkspaceActivitiesQuerySchema, workspaceParamsSchema } from "./validator.js";

export function createActivityRouter(
  activityRepository: ActivityRepository,
  membershipResolver: WorkspaceMembershipResolver,
): Router {
  const router = Router({ mergeParams: true });
  const service = new ActivityService(activityRepository);
  const controller = new ActivityController(service);

  router.use(
    requireAuth,
    validateRequest({ params: workspaceParamsSchema }),
    requireWorkspaceMember(membershipResolver),
    authorize(PERMISSION_POLICIES.ACCESS_WORKSPACE),
  );

  router.get("/", validateRequest({ query: listWorkspaceActivitiesQuerySchema }), controller.list);

  return router;
}
