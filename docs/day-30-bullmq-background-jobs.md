# Day 30 — BullMQ and Background Jobs

## Overview

Day 30 implements asynchronous Redis-backed job queues and worker pools using **BullMQ** for all five expensive background workloads: AI issue analysis, embedding generation, discussion summarization, deadline notification delivery, and weekly project reports.

## Key Changes

- **Queue Definitions & Service (`apps/api/src/jobs/`)**:
  - `queue-definitions.ts`: Defined `QUEUE_NAMES`, per-queue `WORKER_CONCURRENCY` (`2`–`10`), exponential backoff retry policy (`attempts: 3`, `2000ms` base delay), and Dead-Letter payload types.
  - `job-service.ts`: Implemented `BullMqJobQueueService` and `InMemoryJobQueueService` supporting idempotency keys (returning `deduplicated: true` without duplicating queued/completed work), job status polling, Dead-Letter tracking, and strict workspace ownership enforcement (`404` across workspaces).
- **Workers & Standalone Process (`apps/api/src/workers/`, `apps/api/src/worker.ts`)**:
  - `job-processors.ts`: Shared handlers for all 5 queues executing AI, pgvector embedding, notification scan, and weekly summary workloads.
  - `bullmq-workers.ts`: Configures BullMQ `Worker` concurrency limits, failure telemetry logging, and automatic Dead-Letter forwarding (`devtrack-dead-letter`) after retries are exhausted.
  - `worker.ts` & `docker-compose.yml`: Added standalone `worker` service (`pnpm --filter @devtrack/api worker`).
- **Async API & Auto-Enqueue Hooks (`apps/api/src/modules/jobs/`, `issues/service.ts`)**:
  - Mounted `/api/v1/workspaces/:workspaceId/jobs` returning `202 Accepted` for async AI analysis, summarization, embedding, deadline scan, and weekly report jobs, plus `GET /` & `GET /:queueName/:jobId`.
  - Updated `IssueService` to automatically enqueue idempotent embedding generation asynchronously on issue creation and title/description updates.
