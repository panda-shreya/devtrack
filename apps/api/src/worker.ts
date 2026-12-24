import { env } from "./config/env.js";
import { logger } from "./config/logger.js";
import { disconnectPrisma } from "./config/prisma.js";
import { disconnectRedis } from "./config/redis.js";
import { HttpAIServiceClient } from "./modules/ai/client.js";
import { PrismaIssueEmbeddingRepository } from "./modules/ai/embedding-repository.js";
import { PrismaCommentRepository } from "./modules/comments/repository.js";
import { PrismaIssueRepository } from "./modules/issues/repository.js";
import { PrismaNotificationRepository } from "./modules/notifications/repository.js";
import { PrismaProjectRepository } from "./modules/projects/repository.js";
import { createDefaultCacheStore } from "./utils/cache.js";
import { startBullMqWorkers } from "./workers/bullmq-workers.js";

if (!env.REDIS_URL) {
  logger.error("REDIS_URL is required to run the standalone DevTrack BullMQ worker process");
  process.exit(1);
}

const runtime = startBullMqWorkers(env.REDIS_URL, {
  aiClient: new HttpAIServiceClient(),
  projectRepository: new PrismaProjectRepository(),
  issueRepository: new PrismaIssueRepository(),
  commentRepository: new PrismaCommentRepository(),
  embeddingRepository: new PrismaIssueEmbeddingRepository(),
  notificationRepository: new PrismaNotificationRepository(),
  cacheStore: createDefaultCacheStore(),
});

async function shutdown(signal: string): Promise<void> {
  logger.info(`Worker received ${signal}, shutting down gracefully`);
  await runtime.close();
  await Promise.all([disconnectPrisma(), disconnectRedis()]);
  process.exit(0);
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
