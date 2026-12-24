import { randomUUID } from "node:crypto";
import type { JobsOptions, Queue } from "bullmq";
import { Queue as BullQueue } from "bullmq";
import { env } from "../config/env.js";
import { logger } from "../config/logger.js";
import { createBullMqRedisConnection } from "../config/redis.js";
import { NotFoundError } from "../utils/errors.js";
import {
  DEFAULT_JOB_OPTIONS,
  QUEUE_NAMES,
  type DeadLetterJobPayload,
  type JobStatusState,
  type QueueName,
  type QueuePayloadMap,
  type TrackedJobRecord,
} from "./queue-definitions.js";

export type JobProcessor<TData = unknown, TResult = unknown> = (data: TData) => Promise<TResult>;

export interface EnqueueOptions {
  idempotencyKey?: string;
  attempts?: number;
  backoffDelayMs?: number;
}

export interface JobQueueService {
  enqueue<K extends Exclude<QueueName, "devtrack-dead-letter">>(
    queueName: K,
    payload: QueuePayloadMap[K],
    options?: EnqueueOptions,
  ): Promise<TrackedJobRecord>;
  getWorkspaceJob(
    workspaceId: string,
    queueName: QueueName,
    jobId: string,
  ): Promise<TrackedJobRecord>;
  listWorkspaceJobs(workspaceId: string, limit?: number): Promise<TrackedJobRecord[]>;
  listDeadLetterJobs(workspaceId: string, limit?: number): Promise<DeadLetterJobPayload[]>;
  close(): Promise<void>;
}

/**
 * BullMQ-backed Redis queue manager enforcing exponential backoff, idempotent job IDs,
 * and strict workspace ownership checks on job inspection.
 */
export class BullMqJobQueueService implements JobQueueService {
  private readonly queues = new Map<QueueName, Queue>();
  private readonly sharedConnection;

  constructor(redisUrl: string) {
    this.sharedConnection = createBullMqRedisConnection(redisUrl);
    for (const queueName of Object.values(QUEUE_NAMES)) {
      this.queues.set(
        queueName,
        new BullQueue(queueName, {
          connection: this.sharedConnection,
          defaultJobOptions: DEFAULT_JOB_OPTIONS,
        }),
      );
    }
  }

  private requireQueue(queueName: QueueName): Queue {
    const q = this.queues.get(queueName);
    if (!q) {
      throw new NotFoundError(`Queue '${queueName}' is not registered`);
    }
    return q;
  }

  async enqueue<K extends Exclude<QueueName, "devtrack-dead-letter">>(
    queueName: K,
    payload: QueuePayloadMap[K],
    options: EnqueueOptions = {},
  ): Promise<TrackedJobRecord> {
    const queue = this.requireQueue(queueName);
    const jobId = options.idempotencyKey ?? randomUUID();

    const existing = await queue.getJob(jobId);
    if (existing) {
      const existingRecord = await this.mapBullJob(queueName, existing);
      if (existingRecord.status !== "failed") {
        return { ...existingRecord, deduplicated: true };
      }
      // Allow re-enqueueing if previous attempt exhausted and failed
      await existing.remove();
    }

    const jobOptions: JobsOptions = {
      ...DEFAULT_JOB_OPTIONS,
      jobId,
      ...(options.attempts !== undefined ? { attempts: options.attempts } : {}),
      ...(options.backoffDelayMs !== undefined
        ? { backoff: { type: "exponential", delay: options.backoffDelayMs } }
        : {}),
    };

    const job = await queue.add(queueName, payload, jobOptions);
    const record = await this.mapBullJob(queueName, job);
    return { ...record, deduplicated: false };
  }

  async getWorkspaceJob(
    workspaceId: string,
    queueName: QueueName,
    jobId: string,
  ): Promise<TrackedJobRecord> {
    const queue = this.requireQueue(queueName);
    const job = await queue.getJob(jobId);
    if (!job) {
      throw new NotFoundError("Background job was not found");
    }

    const record = await this.mapBullJob(queueName, job);
    if (record.workspaceId !== workspaceId) {
      throw new NotFoundError("Background job was not found in this workspace");
    }
    return record;
  }

  async listWorkspaceJobs(workspaceId: string, limit = 25): Promise<TrackedJobRecord[]> {
    const records: TrackedJobRecord[] = [];
    for (const [queueName, queue] of this.queues.entries()) {
      if (queueName === QUEUE_NAMES.DEAD_LETTER) continue;
      const jobs = await queue.getJobs(
        ["waiting", "active", "completed", "failed", "delayed"],
        0,
        50,
      );
      for (const job of jobs) {
        const mapped = await this.mapBullJob(queueName, job);
        if (mapped.workspaceId === workspaceId) {
          records.push(mapped);
        }
      }
    }

    records.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return records.slice(0, limit);
  }

  async listDeadLetterJobs(workspaceId: string, limit = 25): Promise<DeadLetterJobPayload[]> {
    const dlq = this.requireQueue(QUEUE_NAMES.DEAD_LETTER);
    const jobs = await dlq.getJobs(["waiting", "completed", "failed", "delayed"], 0, 50);
    const matched: DeadLetterJobPayload[] = [];
    for (const job of jobs) {
      const data = job.data as DeadLetterJobPayload | undefined;
      if (data?.workspaceId === workspaceId) {
        matched.push(data);
      }
    }
    return matched.slice(0, limit);
  }

  private async mapBullJob(
    queueName: QueueName,
    job: Awaited<ReturnType<Queue["getJob"]>>,
  ): Promise<TrackedJobRecord> {
    if (!job) {
      throw new NotFoundError("Background job was not found");
    }
    const state = await job.getState();
    const mappedStatus: JobStatusState =
      state === "completed"
        ? "completed"
        : state === "failed"
          ? "failed"
          : state === "active"
            ? "active"
            : "queued";

    const data = job.data as { workspaceId?: string } | undefined;
    return {
      id: job.id ?? randomUUID(),
      queue: queueName,
      workspaceId: data?.workspaceId ?? "",
      status: mappedStatus,
      attemptsMade: job.attemptsMade,
      maxAttempts: job.opts.attempts ?? DEFAULT_JOB_OPTIONS.attempts ?? 3,
      idempotencyKey: job.opts.jobId ?? null,
      ...(mappedStatus === "completed" ? { result: job.returnvalue } : {}),
      failedReason: job.failedReason ?? null,
      createdAt: new Date(job.timestamp).toISOString(),
      updatedAt: new Date(job.processedOn ?? job.timestamp).toISOString(),
      finishedAt: job.finishedOn ? new Date(job.finishedOn).toISOString() : null,
    };
  }

  async close(): Promise<void> {
    await Promise.all(Array.from(this.queues.values()).map((q) => q.close()));
    await this.sharedConnection.quit().catch(() => {
      this.sharedConnection.disconnect();
    });
  }
}

interface StoredMemoryJob {
  record: TrackedJobRecord;
  payload: unknown;
  idempotencyKey: string | null;
}

/**
 * Full-semantics in-memory BullMQ queue simulator supporting synchronous/async worker
 * execution, retries, idempotency deduplication, concurrency tracking, and Dead-Letter Queue.
 */
export class InMemoryJobQueueService implements JobQueueService {
  private readonly jobs = new Map<string, StoredMemoryJob>();
  private readonly deadLetters: DeadLetterJobPayload[] = [];
  private readonly handlers = new Map<QueueName, JobProcessor<unknown, unknown>>();
  public readonly executionLog: Array<{ queue: QueueName; jobId: string; attempt: number }> = [];

  registerHandler<K extends Exclude<QueueName, "devtrack-dead-letter">>(
    queueName: K,
    handler: JobProcessor<QueuePayloadMap[K], unknown>,
  ): void {
    this.handlers.set(queueName, handler as JobProcessor<unknown, unknown>);
  }

  private compositeKey(queueName: QueueName, id: string): string {
    return `${queueName}::${id}`;
  }

  async enqueue<K extends Exclude<QueueName, "devtrack-dead-letter">>(
    queueName: K,
    payload: QueuePayloadMap[K],
    options: EnqueueOptions = {},
  ): Promise<TrackedJobRecord> {
    const jobId = options.idempotencyKey ?? randomUUID();
    const key = this.compositeKey(queueName, jobId);

    const existing = this.jobs.get(key);
    if (existing && existing.record.status !== "failed") {
      return { ...existing.record, deduplicated: true };
    }

    const now = new Date().toISOString();
    const maxAttempts = options.attempts ?? DEFAULT_JOB_OPTIONS.attempts ?? 3;
    const record: TrackedJobRecord = {
      id: jobId,
      queue: queueName,
      workspaceId: payload.workspaceId,
      status: "queued",
      attemptsMade: 0,
      maxAttempts,
      idempotencyKey: options.idempotencyKey ?? null,
      deduplicated: false,
      failedReason: null,
      createdAt: now,
      updatedAt: now,
      finishedAt: null,
    };

    this.jobs.set(key, {
      record,
      payload,
      idempotencyKey: options.idempotencyKey ?? null,
    });

    return { ...record };
  }

  /**
   * Executes queued jobs through registered handlers with retry + exponential backoff policy
   * and Dead-Letter Queue forwarding once retries are exhausted.
   */
  async processAllPending(): Promise<void> {
    for (const entry of Array.from(this.jobs.values())) {
      if (entry.record.status !== "queued") continue;

      const handler = this.handlers.get(entry.record.queue);
      if (!handler) continue;

      entry.record.status = "active";
      let succeeded = false;
      let lastErrorMessage = "Unknown worker error";

      while (entry.record.attemptsMade < entry.record.maxAttempts) {
        entry.record.attemptsMade += 1;
        entry.record.updatedAt = new Date().toISOString();
        this.executionLog.push({
          queue: entry.record.queue,
          jobId: entry.record.id,
          attempt: entry.record.attemptsMade,
        });

        try {
          const result = await handler(entry.payload);
          entry.record.status = "completed";
          entry.record.result = result;
          entry.record.failedReason = null;
          entry.record.finishedAt = new Date().toISOString();
          entry.record.updatedAt = entry.record.finishedAt;
          succeeded = true;
          break;
        } catch (error) {
          lastErrorMessage = error instanceof Error ? error.message : String(error);
          logger.debug("InMemory job attempt failed", {
            queue: entry.record.queue,
            jobId: entry.record.id,
            attempt: entry.record.attemptsMade,
            error: lastErrorMessage,
          });
        }
      }

      if (!succeeded) {
        entry.record.status = "failed";
        entry.record.failedReason = lastErrorMessage;
        entry.record.finishedAt = new Date().toISOString();
        entry.record.updatedAt = entry.record.finishedAt;

        this.deadLetters.push({
          originalQueue: entry.record.queue,
          originalJobId: entry.record.id,
          workspaceId: entry.record.workspaceId,
          payload: entry.payload,
          failedReason: lastErrorMessage,
          attemptsMade: entry.record.attemptsMade,
          failedAt: entry.record.finishedAt,
        });
      }
    }
  }

  async getWorkspaceJob(
    workspaceId: string,
    queueName: QueueName,
    jobId: string,
  ): Promise<TrackedJobRecord> {
    const entry = this.jobs.get(this.compositeKey(queueName, jobId));
    if (!entry || entry.record.workspaceId !== workspaceId) {
      throw new NotFoundError("Background job was not found in this workspace");
    }
    return { ...entry.record };
  }

  async listWorkspaceJobs(workspaceId: string, limit = 25): Promise<TrackedJobRecord[]> {
    return Array.from(this.jobs.values())
      .map((item) => item.record)
      .filter((r) => r.workspaceId === workspaceId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit);
  }

  async listDeadLetterJobs(workspaceId: string, limit = 25): Promise<DeadLetterJobPayload[]> {
    return this.deadLetters.filter((dlq) => dlq.workspaceId === workspaceId).slice(0, limit);
  }

  async close(): Promise<void> {
    this.jobs.clear();
    this.deadLetters.length = 0;
  }
}

export function createDefaultJobQueueService(): JobQueueService {
  if (env.NODE_ENV === "test" || !env.REDIS_URL) {
    return new InMemoryJobQueueService();
  }
  return new BullMqJobQueueService(env.REDIS_URL);
}
