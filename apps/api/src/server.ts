import { createServer } from "node:http";
import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { logger } from "./config/logger.js";
import { disconnectPrisma } from "./config/prisma.js";
import { disconnectRedis } from "./config/redis.js";
import { PrismaWorkspaceMembershipResolver } from "./middleware/rbac.js";
import { HttpAIServiceClient } from "./modules/ai/client.js";
import { PrismaIssueEmbeddingRepository } from "./modules/ai/embedding-repository.js";
import { PrismaCommentRepository } from "./modules/comments/repository.js";
import { PrismaIssueRepository } from "./modules/issues/repository.js";
import { PrismaNotificationRepository } from "./modules/notifications/repository.js";
import { PrismaProjectRepository } from "./modules/projects/repository.js";
import { SocketIoRealtimeBus } from "./sockets/realtime-bus.js";
import { attachSocketServer } from "./sockets/socket-server.js";
import { createDefaultCacheStore } from "./utils/cache.js";
import { startBullMqWorkers, type BullMqWorkerRuntime } from "./workers/bullmq-workers.js";

const realtimeBus = new SocketIoRealtimeBus();
const app = createApp({ realtimeBus });
const httpServer = createServer(app);
const socketServer = attachSocketServer(httpServer, {
  corsOrigins: env.corsOrigins,
  membershipResolver: new PrismaWorkspaceMembershipResolver(),
  realtimeBus,
});

let embeddedWorker: BullMqWorkerRuntime | null = null;
if (env.ENABLE_EMBEDDED_WORKER === "true" && env.REDIS_URL) {
  embeddedWorker = startBullMqWorkers(env.REDIS_URL, {
    aiClient: new HttpAIServiceClient(),
    projectRepository: new PrismaProjectRepository(),
    issueRepository: new PrismaIssueRepository(),
    commentRepository: new PrismaCommentRepository(),
    embeddingRepository: new PrismaIssueEmbeddingRepository(),
    notificationRepository: new PrismaNotificationRepository(),
    cacheStore: createDefaultCacheStore(),
  });
  logger.info("Embedded BullMQ workers started inside API process");
}

httpServer.listen(env.PORT, () => {
  logger.info(`API & Socket.IO listening on http://localhost:${env.PORT}`, {
    env: env.NODE_ENV,
    corsOrigins: env.corsOrigins,
    embeddedWorker: Boolean(embeddedWorker),
  });
});

function shutdown(signal: string): void {
  logger.info(`Received ${signal}, shutting down gracefully`);
  void Promise.all([
    socketServer.close().catch((error: unknown) => {
      logger.error("Error closing Socket.IO server", {
        error: error instanceof Error ? error.message : String(error),
      });
    }),
    embeddedWorker
      ? embeddedWorker.close().catch((error: unknown) => {
          logger.error("Error closing embedded BullMQ workers", {
            error: error instanceof Error ? error.message : String(error),
          });
        })
      : Promise.resolve(),
  ]).finally(() => {
    httpServer.close(() => {
      void Promise.all([disconnectPrisma(), disconnectRedis()])
        .catch((error: unknown) => {
          logger.error("Error disconnecting datastores during shutdown", {
            error: error instanceof Error ? error.message : String(error),
          });
        })
        .finally(() => {
          process.exit(0);
        });
    });
  });
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
