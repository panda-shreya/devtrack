import { Queue, Worker, type Job } from "bullmq";
import { logger } from "../config/logger.js";
import { createBullMqRedisConnection } from "../config/redis.js";
import {
  QUEUE_NAMES,
  WORKER_CONCURRENCY,
  type DeadLetterJobPayload,
  type QueueName,
} from "../jobs/queue-definitions.js";
import { createJobHandlers, type JobProcessorDependencies } from "./job-processors.js";

export interface BullMqWorkerRuntime {
  close(): Promise<void>;
}

/**
 * Starts isolated BullMQ Workers for all 5 background queues with explicit concurrency limits,
 * failure telemetry, and Dead-Letter Queue forwarding after retries are exhausted.
 */
export function startBullMqWorkers(
  redisUrl: string,
  deps: JobProcessorDependencies,
): BullMqWorkerRuntime {
  const connection = createBullMqRedisConnection(redisUrl);
  const deadLetterQueue = new Queue(QUEUE_NAMES.DEAD_LETTER, { connection });
  const handlers = createJobHandlers(deps);

  const workers: Worker[] = [];

  const registerWorker = <K extends Exclude<QueueName, "devtrack-dead-letter">>(queueName: K) => {
    const concurrency = WORKER_CONCURRENCY[queueName];
    const worker = new Worker(
      queueName,
      async (job: Job) => {
        const handler = handlers[queueName] as (payload: unknown) => Promise<unknown>;
        return handler(job.data);
      },
      {
        connection,
        concurrency,
      },
    );

    worker.on("completed", (job: Job) => {
      logger.info("Background job completed", {
        queue: queueName,
        jobId: job.id,
        attemptsMade: job.attemptsMade,
      });
    });

    worker.on("failed", (job: Job | undefined, error: Error) => {
      const maxAttempts = job?.opts.attempts ?? 3;
      const attemptsMade = job?.attemptsMade ?? 0;

      logger.error("Background job failed", {
        queue: queueName,
        jobId: job?.id,
        attemptsMade,
        maxAttempts,
        error: error.message,
      });

      if (job && attemptsMade >= maxAttempts) {
        const data = job.data as { workspaceId?: string } | undefined;
        const dlqPayload: DeadLetterJobPayload = {
          originalQueue: queueName,
          originalJobId: job.id ?? "unknown",
          workspaceId: data?.workspaceId ?? "",
          payload: job.data,
          failedReason: error.message,
          attemptsMade,
          failedAt: new Date().toISOString(),
        };

        void deadLetterQueue
          .add("dead-letter-event", dlqPayload, {
            removeOnComplete: { age: 604800, count: 1000 },
          })
          .catch((dlqErr: unknown) => {
            logger.error("Failed to push job into Dead-Letter Queue", {
              queue: queueName,
              jobId: job.id,
              error: dlqErr instanceof Error ? dlqErr.message : String(dlqErr),
            });
          });
      }
    });

    workers.push(worker);
  };

  registerWorker(QUEUE_NAMES.AI_ISSUE_ANALYSIS);
  registerWorker(QUEUE_NAMES.EMBEDDING_GENERATION);
  registerWorker(QUEUE_NAMES.DISCUSSION_SUMMARIZATION);
  registerWorker(QUEUE_NAMES.NOTIFICATION_DELIVERY);
  registerWorker(QUEUE_NAMES.WEEKLY_SUMMARIES);

  logger.info("BullMQ workers started", {
    queues: Object.keys(WORKER_CONCURRENCY),
    concurrency: WORKER_CONCURRENCY,
  });

  return {
    async close() {
      await Promise.all(workers.map((w) => w.close()));
      await deadLetterQueue.close();
      await connection.quit().catch(() => {
        connection.disconnect();
      });
    },
  };
}
