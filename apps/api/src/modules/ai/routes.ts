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
import type { CommentRepository } from "../comments/repository.js";
import type { IssueRepository } from "../issues/repository.js";
import type { ProjectRepository } from "../projects/repository.js";
import type { AIServiceClient } from "./client.js";
import { AiGatewayController } from "./controller.js";
import type { IssueEmbeddingRepository } from "./embedding-repository.js";
import { AiGatewayService } from "./service.js";
import {
  categorizeIssueBodySchema,
  findDuplicatesBodySchema,
  generateIssueDraftBodySchema,
  issueEmbeddingParamsSchema,
  issueRefParamsSchema,
  prioritizeIssuesBodySchema,
  projectAssistantBodySchema,
  summarizeDiscussionBodySchema,
  workspaceParamsSchema,
} from "./validator.js";

export function createAiRouter(
  aiClient: AIServiceClient,
  projectRepository: ProjectRepository,
  issueRepository: IssueRepository,
  commentRepository: CommentRepository,
  embeddingRepository: IssueEmbeddingRepository,
  membershipResolver: WorkspaceMembershipResolver,
  cacheStore: CacheStore = new NoopCacheStore(),
): Router {
  const router = Router({ mergeParams: true });
  const service = new AiGatewayService(
    aiClient,
    projectRepository,
    issueRepository,
    commentRepository,
    embeddingRepository,
    cacheStore,
  );
  const controller = new AiGatewayController(service);

  router.use(
    requireAuth,
    validateRequest({ params: workspaceParamsSchema }),
    requireWorkspaceMember(membershipResolver),
    createRateLimiter({ windowMs: 60_000, max: 30 }),
  );

  router.post(
    "/issues/draft",
    authorize(PERMISSION_POLICIES.CREATE_ISSUE),
    validateRequest({ body: generateIssueDraftBodySchema }),
    controller.generateIssueDraft,
  );

  router.post(
    "/issues/categorize",
    authorize(PERMISSION_POLICIES.CREATE_ISSUE),
    validateRequest({ body: categorizeIssueBodySchema }),
    controller.categorizeIssue,
  );

  router.post(
    "/issues/duplicates",
    authorize(PERMISSION_POLICIES.ACCESS_WORKSPACE),
    validateRequest({ body: findDuplicatesBodySchema }),
    controller.findDuplicates,
  );

  router.post(
    "/issues/:issueId/embed",
    authorize(PERMISSION_POLICIES.CREATE_ISSUE),
    validateRequest({ params: issueEmbeddingParamsSchema }),
    controller.embedIssue,
  );

  router.post(
    "/issues/:issueId/summarize",
    authorize(PERMISSION_POLICIES.ACCESS_WORKSPACE),
    validateRequest({ params: issueRefParamsSchema, body: summarizeDiscussionBodySchema }),
    controller.summarizeDiscussion,
  );

  router.post(
    "/assistant",
    authorize(PERMISSION_POLICIES.ACCESS_WORKSPACE),
    validateRequest({ body: projectAssistantBodySchema }),
    controller.askProjectAssistant,
  );

  router.post(
    "/prioritize",
    authorize(PERMISSION_POLICIES.ACCESS_WORKSPACE),
    validateRequest({ body: prioritizeIssuesBodySchema }),
    controller.prioritizeIssues,
  );

  return router;
}
