import { Router } from "express";
import { requireAuth } from "../../middleware/auth.js";
import {
  authorize,
  PERMISSION_POLICIES,
  requireWorkspaceMember,
  type WorkspaceMembershipResolver,
} from "../../middleware/rbac.js";
import { validateRequest } from "../../middleware/validate.js";
import { WorkspaceController } from "./controller.js";
import type { WorkspaceRepository } from "./repository.js";
import { WorkspaceService } from "./service.js";
import {
  acceptInvitationBodySchema,
  createInvitationBodySchema,
  createWorkspaceBodySchema,
  invitationParamsSchema,
  memberParamsSchema,
  updateMemberRoleBodySchema,
  updateWorkspaceBodySchema,
  workspaceParamsSchema,
} from "./validator.js";

export function createWorkspaceRouter(
  workspaceRepository: WorkspaceRepository,
  membershipResolver: WorkspaceMembershipResolver,
): Router {
  const router = Router();
  const service = new WorkspaceService(workspaceRepository);
  const controller = new WorkspaceController(service);

  router.use(requireAuth);

  // User-scoped workspace bootstrap & invitation acceptance
  router.get("/", controller.list);
  router.post("/", validateRequest({ body: createWorkspaceBodySchema }), controller.create);
  router.post(
    "/invitations/accept",
    validateRequest({ body: acceptInvitationBodySchema }),
    controller.acceptInvitation,
  );

  // Workspace-scoped routes guarded by membership + RBAC
  const scopedRouter = Router({ mergeParams: true });
  scopedRouter.use(
    validateRequest({ params: workspaceParamsSchema }),
    requireWorkspaceMember(membershipResolver),
  );

  scopedRouter.get("/", authorize(PERMISSION_POLICIES.ACCESS_WORKSPACE), controller.getById);
  scopedRouter.patch(
    "/",
    authorize(PERMISSION_POLICIES.MANAGE_WORKSPACE),
    validateRequest({ body: updateWorkspaceBodySchema }),
    controller.update,
  );

  scopedRouter.get(
    "/members",
    authorize(PERMISSION_POLICIES.ACCESS_WORKSPACE),
    controller.listMembers,
  );
  scopedRouter.patch(
    "/members/:memberId",
    authorize(PERMISSION_POLICIES.UPDATE_MEMBER_ROLE),
    validateRequest({ params: memberParamsSchema, body: updateMemberRoleBodySchema }),
    controller.updateMemberRole,
  );
  scopedRouter.delete(
    "/members/:memberId",
    authorize(PERMISSION_POLICIES.REMOVE_MEMBER),
    validateRequest({ params: memberParamsSchema }),
    controller.removeMember,
  );

  scopedRouter.get(
    "/invitations",
    authorize(PERMISSION_POLICIES.INVITE_MEMBER),
    controller.listInvitations,
  );
  scopedRouter.post(
    "/invitations",
    authorize(PERMISSION_POLICIES.INVITE_MEMBER),
    validateRequest({ body: createInvitationBodySchema }),
    controller.createInvitation,
  );
  scopedRouter.delete(
    "/invitations/:invitationId",
    authorize(PERMISSION_POLICIES.INVITE_MEMBER),
    validateRequest({ params: invitationParamsSchema }),
    controller.revokeInvitation,
  );

  router.use("/:workspaceId", scopedRouter);

  return router;
}
