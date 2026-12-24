import { Router } from "express";
import { env } from "../../config/env.js";
import { requireAuth } from "../../middleware/auth.js";
import {
  authorize,
  PERMISSION_POLICIES,
  requireWorkspaceMember,
  type WorkspaceMembershipResolver,
} from "../../middleware/rbac.js";
import { validateRequest } from "../../middleware/validate.js";
import { NoopCacheStore, type CacheStore } from "../../utils/cache.js";
import { DoraController } from "./controller.js";
import type { DoraRepository } from "./repository.js";
import { DoraService } from "./service.js";
import {
  doraQuerySchema,
  githubWebhookBodySchema,
  recordDeploymentBodySchema,
  recoverDeploymentBodySchema,
  recoverDeploymentParamsSchema,
  workspaceParamsSchema,
} from "./validator.js";

export function createDoraWebhookRouter(
  doraRepository: DoraRepository,
  options: {
    cacheStore?: CacheStore;
    githubWebhookSecret?: string | undefined;
  } = {},
): Router {
  const router = Router({ mergeParams: true });
  const webhookSecret = options.githubWebhookSecret ?? env.GITHUB_WEBHOOK_SECRET;
  const service = new DoraService(doraRepository, options.cacheStore ?? new NoopCacheStore(), {
    githubWebhookSecret: webhookSecret,
  });
  const controller = new DoraController(service, webhookSecret);

  router.post(
    "/github",
    validateRequest({ params: workspaceParamsSchema, body: githubWebhookBodySchema }),
    controller.ingestGithubWebhook,
  );

  return router;
}

export function createDoraRouter(
  doraRepository: DoraRepository,
  membershipResolver: WorkspaceMembershipResolver,
  options: {
    cacheStore?: CacheStore;
    githubWebhookSecret?: string | undefined;
  } = {},
): Router {
  const router = Router({ mergeParams: true });
  const webhookSecret = options.githubWebhookSecret ?? env.GITHUB_WEBHOOK_SECRET;
  const service = new DoraService(doraRepository, options.cacheStore ?? new NoopCacheStore(), {
    githubWebhookSecret: webhookSecret,
  });
  const controller = new DoraController(service, webhookSecret);

  router.use(
    requireAuth,
    validateRequest({ params: workspaceParamsSchema }),
    requireWorkspaceMember(membershipResolver),
  );

  router.get(
    "/",
    authorize(PERMISSION_POLICIES.ACCESS_WORKSPACE),
    validateRequest({ query: doraQuerySchema }),
    controller.getDoraReport,
  );

  router.post(
    "/deployments",
    authorize(PERMISSION_POLICIES.RECORD_DEPLOYMENT),
    validateRequest({ body: recordDeploymentBodySchema }),
    controller.recordDeployment,
  );

  router.patch(
    "/deployments/:deploymentId/recover",
    authorize(PERMISSION_POLICIES.RECORD_DEPLOYMENT),
    validateRequest({ params: recoverDeploymentParamsSchema, body: recoverDeploymentBodySchema }),
    controller.markRecovered,
  );

  return router;
}
