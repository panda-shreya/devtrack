import { Router } from "express";
import { requireAuth } from "../../middleware/auth.js";
import {
  authorize,
  PERMISSION_POLICIES,
  requireWorkspaceMember,
  type WorkspaceMembershipResolver,
} from "../../middleware/rbac.js";
import { validateRequest } from "../../middleware/validate.js";
import { NoopCacheStore, type CacheStore } from "../../utils/cache.js";
import { ProjectController } from "./controller.js";
import type { ProjectRepository } from "./repository.js";
import { ProjectService } from "./service.js";
import {
  addProjectMemberBodySchema,
  createProjectBodySchema,
  listProjectsQuerySchema,
  projectMemberParamsSchema,
  projectParamsSchema,
  updateProjectBodySchema,
  updateProjectMemberBodySchema,
  workspaceParamsSchema,
} from "./validator.js";

export function createProjectRouter(
  projectRepository: ProjectRepository,
  membershipResolver: WorkspaceMembershipResolver,
  cacheStore: CacheStore = new NoopCacheStore(),
): Router {
  const router = Router({ mergeParams: true });
  const service = new ProjectService(projectRepository, cacheStore);
  const controller = new ProjectController(service);

  router.use(
    requireAuth,
    validateRequest({ params: workspaceParamsSchema }),
    requireWorkspaceMember(membershipResolver),
  );

  router.get(
    "/",
    authorize(PERMISSION_POLICIES.ACCESS_WORKSPACE),
    validateRequest({ query: listProjectsQuerySchema }),
    controller.list,
  );

  router.post(
    "/",
    authorize(PERMISSION_POLICIES.CREATE_PROJECT),
    validateRequest({ body: createProjectBodySchema }),
    controller.create,
  );

  router.get(
    "/:projectId",
    authorize(PERMISSION_POLICIES.ACCESS_WORKSPACE),
    validateRequest({ params: projectParamsSchema }),
    controller.getById,
  );

  router.get(
    "/:projectId/overview",
    authorize(PERMISSION_POLICIES.ACCESS_WORKSPACE),
    validateRequest({ params: projectParamsSchema }),
    controller.getOverview,
  );

  router.patch(
    "/:projectId",
    authorize(PERMISSION_POLICIES.UPDATE_PROJECT),
    validateRequest({ params: projectParamsSchema, body: updateProjectBodySchema }),
    controller.update,
  );

  router.delete(
    "/:projectId",
    authorize(PERMISSION_POLICIES.DELETE_PROJECT),
    validateRequest({ params: projectParamsSchema }),
    controller.archive,
  );

  router.post(
    "/:projectId/restore",
    authorize(PERMISSION_POLICIES.UPDATE_PROJECT),
    validateRequest({ params: projectParamsSchema }),
    controller.restore,
  );

  router.get(
    "/:projectId/members",
    authorize(PERMISSION_POLICIES.ACCESS_WORKSPACE),
    validateRequest({ params: projectParamsSchema }),
    controller.listMembers,
  );

  router.post(
    "/:projectId/members",
    authorize(PERMISSION_POLICIES.UPDATE_PROJECT),
    validateRequest({ params: projectParamsSchema, body: addProjectMemberBodySchema }),
    controller.addMember,
  );

  router.patch(
    "/:projectId/members/:projectMemberId",
    authorize(PERMISSION_POLICIES.UPDATE_PROJECT),
    validateRequest({ params: projectMemberParamsSchema, body: updateProjectMemberBodySchema }),
    controller.updateMemberRole,
  );

  router.delete(
    "/:projectId/members/:projectMemberId",
    authorize(PERMISSION_POLICIES.UPDATE_PROJECT),
    validateRequest({ params: projectMemberParamsSchema }),
    controller.removeMember,
  );

  return router;
}
