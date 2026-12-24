import { Router } from "express";
import { requireAuth } from "../../middleware/auth.js";
import {
  authorize,
  PERMISSION_POLICIES,
  requireWorkspaceMember,
  type WorkspaceMembershipResolver,
} from "../../middleware/rbac.js";
import { validateRequest } from "../../middleware/validate.js";
import { NoopRealtimeEventBus, type RealtimeEventBus } from "../../sockets/realtime-bus.js";
import { workspaceParamsSchema } from "../../utils/validation-schemas.js";
import { NotificationController } from "./controller.js";
import type { NotificationRepository } from "./repository.js";
import { NotificationService } from "./service.js";
import {
  listNotificationsQuerySchema,
  markAllReadBodySchema,
  notificationIdParamsSchema,
  scanDeadlinesBodySchema,
  workspaceNotificationParamsSchema,
} from "./validator.js";

export function createNotificationRouter(
  notificationRepository: NotificationRepository,
  membershipResolver: WorkspaceMembershipResolver,
): Router {
  const router = Router();
  const service = new NotificationService(notificationRepository, membershipResolver);
  const controller = new NotificationController(service);

  router.use(requireAuth);

  router.get("/", validateRequest({ query: listNotificationsQuerySchema }), controller.list);
  router.post(
    "/read-all",
    validateRequest({ body: markAllReadBodySchema }),
    controller.markAllRead,
  );
  router.patch(
    "/:notificationId/read",
    validateRequest({ params: notificationIdParamsSchema }),
    controller.markRead,
  );

  return router;
}

export function createWorkspaceNotificationRouter(
  notificationRepository: NotificationRepository,
  membershipResolver: WorkspaceMembershipResolver,
  realtimeBus: RealtimeEventBus = new NoopRealtimeEventBus(),
): Router {
  const router = Router({ mergeParams: true });
  const service = new NotificationService(notificationRepository, membershipResolver, realtimeBus);
  const controller = new NotificationController(service);

  router.use(
    requireAuth,
    validateRequest({ params: workspaceParamsSchema }),
    requireWorkspaceMember(membershipResolver),
    authorize(PERMISSION_POLICIES.ACCESS_WORKSPACE),
  );

  router.get("/", validateRequest({ query: listNotificationsQuerySchema }), controller.list);
  router.post("/read-all", controller.markAllRead);
  router.post(
    "/scan-deadlines",
    validateRequest({ body: scanDeadlinesBodySchema }),
    controller.scanDeadlines,
  );
  router.patch(
    "/:notificationId/read",
    validateRequest({ params: workspaceNotificationParamsSchema }),
    controller.markRead,
  );

  return router;
}
