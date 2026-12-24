import type { HealthCheckResponse } from "@devtrack/shared";
import type { Request, Response } from "express";
import { env } from "../../config/env.js";
import { getPrismaClient } from "../../config/prisma.js";
import { getRedisClient } from "../../config/redis.js";
import { sendSuccess } from "../../utils/api-response.js";

const API_VERSION = "0.1.0";

export type DependencyState = "ok" | "error" | "skipped";

export interface ReadinessCheckResult {
  service: string;
  status: "ready" | "degraded";
  version: string;
  timestamp: string;
  uptimeSeconds: number;
  checks: {
    postgres: DependencyState;
    redis: DependencyState;
  };
}

export type ReadinessProbe = () => Promise<{
  postgres: DependencyState;
  redis: DependencyState;
}>;

export const defaultReadinessProbe: ReadinessProbe = async () => {
  let postgres: DependencyState = "skipped";
  let redis: DependencyState = "skipped";

  if (env.DATABASE_URL) {
    try {
      await getPrismaClient().$queryRawUnsafe("SELECT 1");
      postgres = "ok";
    } catch {
      postgres = "error";
    }
  }

  const redisClient = getRedisClient();
  if (redisClient) {
    try {
      if (redisClient.status === "wait") {
        await redisClient.connect();
      } else if (redisClient.status === "connecting") {
        await new Promise<void>((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error("Redis connect timeout")), 2500);
          const cleanup = () => {
            clearTimeout(timer);
            redisClient.off("ready", onReady);
            redisClient.off("error", onError);
          };
          const onReady = () => {
            cleanup();
            resolve();
          };
          const onError = (err: Error) => {
            cleanup();
            reject(err);
          };
          redisClient.once("ready", onReady);
          redisClient.once("error", onError);
        });
      }
      const pong = await redisClient.ping();
      redis = pong === "PONG" ? "ok" : "error";
    } catch {
      redis = "error";
    }
  }

  return { postgres, redis };
};

function buildHealthPayload(): HealthCheckResponse {
  return {
    service: "devtrack-api",
    status: "ok",
    version: API_VERSION,
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.floor(process.uptime()),
  };
}

/**
 * Root infrastructure liveness probe (/health).
 */
export function getRootHealth(_req: Request, res: Response<HealthCheckResponse>): void {
  res.status(200).json(buildHealthPayload());
}

/**
 * Dependency readiness probe (/health/ready) verifying PostgreSQL and Redis connectivity.
 */
export function createReadinessHandler(probe: ReadinessProbe = defaultReadinessProbe) {
  return async (_req: Request, res: Response<ReadinessCheckResult>): Promise<void> => {
    const checks = await probe();
    const healthy = checks.postgres !== "error" && checks.redis !== "error";

    res.status(healthy ? 200 : 503).json({
      service: "devtrack-api",
      status: healthy ? "ready" : "degraded",
      version: API_VERSION,
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.floor(process.uptime()),
      checks,
    });
  };
}

/**
 * Versioned API health endpoint wrapped in the standard DevTrack response envelope.
 */
export function getApiHealth(req: Request, res: Response): void {
  sendSuccess(req, res, buildHealthPayload());
}
