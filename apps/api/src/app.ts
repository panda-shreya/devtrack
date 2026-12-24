import cookieParser from "cookie-parser";
import cors from "cors";
import express, { type Express, type Router } from "express";
import helmet from "helmet";
import { env } from "./config/env.js";
import { createDefaultJobQueueService, type JobQueueService } from "./jobs/job-service.js";
import { errorHandler, notFoundHandler } from "./middleware/error-handler.js";
import { createRateLimiter } from "./middleware/rate-limit.js";
import { requestIdMiddleware } from "./middleware/request-id.js";
import { requestLoggerMiddleware } from "./middleware/request-logger.js";
import {
  PrismaWorkspaceMembershipResolver,
  type WorkspaceMembershipResolver,
} from "./middleware/rbac.js";
import { requestTimeoutMiddleware } from "./middleware/timeout.js";
import {
  PrismaActivityRepository,
  type ActivityRepository,
} from "./modules/activities/repository.js";
import { createActivityRouter } from "./modules/activities/routes.js";
import {
  PrismaAnalyticsRepository,
  type AnalyticsRepository,
} from "./modules/analytics/repository.js";
import { createAnalyticsRouter } from "./modules/analytics/routes.js";
import { HttpAIServiceClient, type AIServiceClient } from "./modules/ai/client.js";
import {
  PrismaIssueEmbeddingRepository,
  type IssueEmbeddingRepository,
} from "./modules/ai/embedding-repository.js";
import { PrismaDoraRepository, type DoraRepository } from "./modules/dora/repository.js";
import { createDoraRouter, createDoraWebhookRouter } from "./modules/dora/routes.js";
import { createAiRouter } from "./modules/ai/routes.js";
import {
  PrismaAttachmentRepository,
  type AttachmentRepository,
} from "./modules/attachments/repository.js";
import {
  createAttachmentRouter,
  createSignedAttachmentRouter,
} from "./modules/attachments/routes.js";
import { PrismaAuthRepository, type AuthRepository } from "./modules/auth/repository.js";
import { createAuthRouter } from "./modules/auth/routes.js";
import { PrismaCommentRepository, type CommentRepository } from "./modules/comments/repository.js";
import { createCommentRouter } from "./modules/comments/routes.js";
import {
  createDefaultObjectStorageProvider,
  type ObjectStorageProvider,
} from "./utils/object-storage.js";
import {
  createReadinessHandler,
  getRootHealth,
  type ReadinessProbe,
} from "./modules/health/controller.js";
import { createHealthRouter } from "./modules/health/routes.js";
import { PrismaIssueRepository, type IssueRepository } from "./modules/issues/repository.js";
import { createIssueRouter } from "./modules/issues/routes.js";
import { createJobsRouter } from "./modules/jobs/routes.js";
import {
  PrismaNotificationRepository,
  type NotificationRepository,
} from "./modules/notifications/repository.js";
import {
  createNotificationRouter,
  createWorkspaceNotificationRouter,
} from "./modules/notifications/routes.js";
import { PrismaProjectRepository, type ProjectRepository } from "./modules/projects/repository.js";
import { createProjectRouter } from "./modules/projects/routes.js";
import { createWorkspaceDashboardRouter } from "./modules/workspaces/dashboard.js";
import {
  PrismaWorkspaceRepository,
  type WorkspaceRepository,
} from "./modules/workspaces/repository.js";
import { createWorkspaceRouter } from "./modules/workspaces/routes.js";
import { NoopRealtimeEventBus, type RealtimeEventBus } from "./sockets/realtime-bus.js";
import { createDefaultCacheStore, type CacheStore } from "./utils/cache.js";

export interface CreateAppOptions {
  corsOrigins?: readonly string[];
  rateLimitMax?: number;
  rateLimitWindowMs?: number;
  authRateLimitMax?: number;
  authRateLimitWindowMs?: number;
  requestTimeoutMs?: number;
  authRepository?: AuthRepository;
  membershipResolver?: WorkspaceMembershipResolver;
  workspaceRepository?: WorkspaceRepository;
  projectRepository?: ProjectRepository;
  issueRepository?: IssueRepository;
  commentRepository?: CommentRepository;
  attachmentRepository?: AttachmentRepository;
  activityRepository?: ActivityRepository;
  analyticsRepository?: AnalyticsRepository;
  doraRepository?: DoraRepository;
  githubWebhookSecret?: string;
  notificationRepository?: NotificationRepository;
  aiClient?: AIServiceClient;
  embeddingRepository?: IssueEmbeddingRepository;
  cacheStore?: CacheStore;
  jobQueue?: JobQueueService;
  realtimeBus?: RealtimeEventBus;
  storageProvider?: ObjectStorageProvider;
  readinessProbe?: ReadinessProbe;
  /** Optional hook for injecting test routes before 404/error handlers */
  registerExtraRoutes?: (apiRouter: Router) => void;
}

/**
 * Builds the Express application instance without binding to a network port
 * so integration tests can invoke it directly via Supertest.
 */
export function createApp(options: CreateAppOptions = {}): Express {
  const app = express();
  const allowedOrigins = new Set(options.corsOrigins ?? env.corsOrigins);

  app.disable("x-powered-by");
  app.set("trust proxy", env.TRUST_PROXY);

  app.use(requestIdMiddleware);
  app.use(requestLoggerMiddleware);
  app.use(requestTimeoutMiddleware(options.requestTimeoutMs ?? env.REQUEST_TIMEOUT_MS));
  app.use(helmet());
  app.use(
    cors({
      origin(origin, callback) {
        // Allow non-browser clients (curl, server-to-server, healthchecks) with no Origin header
        if (!origin || allowedOrigins.has(origin)) {
          callback(null, true);
          return;
        }
        callback(null, false);
      },
      credentials: true,
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization", "X-Request-Id"],
    }),
  );

  app.use(cookieParser());
  app.use(
    express.json({
      limit: "1mb",
      verify: (req, _res, buf) => {
        (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
      },
    }),
  );

  // Infrastructure liveness & readiness probes outside rate-limited /api/v1 prefix
  app.get("/health", getRootHealth);
  app.get("/health/ready", createReadinessHandler(options.readinessProbe));

  const apiRouter = express.Router();
  apiRouter.use(
    createRateLimiter({
      windowMs: options.rateLimitWindowMs ?? env.RATE_LIMIT_WINDOW_MS,
      max: options.rateLimitMax ?? env.RATE_LIMIT_MAX_REQUESTS,
    }),
  );

  const authRepository = options.authRepository ?? new PrismaAuthRepository();
  const membershipResolver = options.membershipResolver ?? new PrismaWorkspaceMembershipResolver();
  const workspaceRepository = options.workspaceRepository ?? new PrismaWorkspaceRepository();
  const projectRepository = options.projectRepository ?? new PrismaProjectRepository();
  const issueRepository = options.issueRepository ?? new PrismaIssueRepository();
  const commentRepository = options.commentRepository ?? new PrismaCommentRepository();
  const attachmentRepository = options.attachmentRepository ?? new PrismaAttachmentRepository();
  const activityRepository = options.activityRepository ?? new PrismaActivityRepository();
  const analyticsRepository = options.analyticsRepository ?? new PrismaAnalyticsRepository();
  const doraRepository = options.doraRepository ?? new PrismaDoraRepository();
  const notificationRepository =
    options.notificationRepository ?? new PrismaNotificationRepository();
  const aiClient = options.aiClient ?? new HttpAIServiceClient();
  const embeddingRepository = options.embeddingRepository ?? new PrismaIssueEmbeddingRepository();
  const cacheStore = options.cacheStore ?? createDefaultCacheStore();
  const jobQueue = options.jobQueue ?? createDefaultJobQueueService();
  const realtimeBus = options.realtimeBus ?? new NoopRealtimeEventBus();
  const storageProvider = options.storageProvider ?? createDefaultObjectStorageProvider();

  apiRouter.use("/health", createHealthRouter());
  apiRouter.use(
    "/auth",
    (_req, res, next) => {
      res.setHeader("Cache-Control", "no-store");
      next();
    },
    createAuthRouter(authRepository, {
      rateLimitMax: options.authRateLimitMax ?? env.AUTH_RATE_LIMIT_MAX_REQUESTS,
      rateLimitWindowMs: options.authRateLimitWindowMs ?? env.AUTH_RATE_LIMIT_WINDOW_MS,
    }),
  );
  apiRouter.use(
    "/attachments/signed",
    createSignedAttachmentRouter(attachmentRepository, storageProvider),
  );
  apiRouter.use(
    "/notifications",
    createNotificationRouter(notificationRepository, membershipResolver),
  );
  apiRouter.use(
    "/workspaces/:workspaceId/dora/webhooks",
    createDoraWebhookRouter(doraRepository, {
      cacheStore,
      githubWebhookSecret: options.githubWebhookSecret,
    }),
  );
  apiRouter.use("/workspaces", createWorkspaceRouter(workspaceRepository, membershipResolver));
  apiRouter.use(
    "/workspaces/:workspaceId/dashboard",
    createWorkspaceDashboardRouter(
      projectRepository,
      issueRepository,
      activityRepository,
      membershipResolver,
      cacheStore,
    ),
  );
  apiRouter.use(
    "/workspaces/:workspaceId/analytics",
    createAnalyticsRouter(analyticsRepository, membershipResolver, {
      projectRepository,
      issueRepository,
      aiClient,
      cacheStore,
    }),
  );
  apiRouter.use(
    "/workspaces/:workspaceId/dora",
    createDoraRouter(doraRepository, membershipResolver, {
      cacheStore,
      githubWebhookSecret: options.githubWebhookSecret,
    }),
  );
  apiRouter.use(
    "/workspaces/:workspaceId/activities",
    createActivityRouter(activityRepository, membershipResolver),
  );
  apiRouter.use(
    "/workspaces/:workspaceId/notifications",
    createWorkspaceNotificationRouter(notificationRepository, membershipResolver, realtimeBus),
  );
  apiRouter.use(
    "/workspaces/:workspaceId/ai",
    createAiRouter(
      aiClient,
      projectRepository,
      issueRepository,
      commentRepository,
      embeddingRepository,
      membershipResolver,
      cacheStore,
    ),
  );
  apiRouter.use(
    "/workspaces/:workspaceId/projects",
    createProjectRouter(projectRepository, membershipResolver, cacheStore),
  );
  apiRouter.use(
    "/workspaces/:workspaceId/issues/:issueId/comments",
    createCommentRouter(commentRepository, membershipResolver, realtimeBus),
  );
  apiRouter.use(
    "/workspaces/:workspaceId/issues/:issueId/attachments",
    createAttachmentRouter(attachmentRepository, storageProvider, membershipResolver),
  );
  apiRouter.use(
    "/workspaces/:workspaceId/issues",
    createIssueRouter(issueRepository, membershipResolver, cacheStore, jobQueue, realtimeBus),
  );
  apiRouter.use(
    "/workspaces/:workspaceId/jobs",
    createJobsRouter(jobQueue, projectRepository, issueRepository, membershipResolver),
  );

  if (options.registerExtraRoutes) {
    options.registerExtraRoutes(apiRouter);
  }

  app.use("/api/v1", apiRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
