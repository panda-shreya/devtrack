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
import { CommentController } from "./controller.js";
import type { CommentRepository } from "./repository.js";
import { CommentService } from "./service.js";
import {
  commentBodySchema,
  commentParamsSchema,
  issueRefParamsSchema,
  listCommentsQuerySchema,
} from "./validator.js";

export function createCommentRouter(
  commentRepository: CommentRepository,
  membershipResolver: WorkspaceMembershipResolver,
  realtimeBus: RealtimeEventBus = new NoopRealtimeEventBus(),
): Router {
  const router = Router({ mergeParams: true });
  const service = new CommentService(commentRepository, realtimeBus);
  const controller = new CommentController(service);

  router.use(
    requireAuth,
    validateRequest({ params: issueRefParamsSchema }),
    requireWorkspaceMember(membershipResolver),
    authorize(PERMISSION_POLICIES.ACCESS_WORKSPACE),
  );

  router.get("/", validateRequest({ query: listCommentsQuerySchema }), controller.list);

  router.post("/", validateRequest({ body: commentBodySchema }), controller.create);

  router.patch(
    "/:commentId",
    validateRequest({ params: commentParamsSchema, body: commentBodySchema }),
    controller.update,
  );

  router.delete("/:commentId", validateRequest({ params: commentParamsSchema }), controller.remove);

  return router;
}
