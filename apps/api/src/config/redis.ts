import { Redis } from "ioredis";
import { env } from "./env.js";
import { logger } from "./logger.js";

let redisSingleton: Redis | null = null;

/**
 * Creates a fail-open ioredis client tuned for low-latency Express cache reads.
 * Note: BullMQ workers (Day 30) create dedicated connections with maxRetriesPerRequest: null.
 */
export function createRedisClient(redisUrl: string): Redis {
  const client = new Redis(redisUrl, {
    lazyConnect: true,
    connectTimeout: 3000,
    maxRetriesPerRequest: 2,
    enableOfflineQueue: false,
    retryStrategy(times: number) {
      // Cap backoff at 5 seconds to avoid log storms during local dev without Redis
      return Math.min(times * 250, 5000);
    },
  });

  client.on("error", (error: Error) => {
    logger.warn("Redis connection warning (cache failing open to PostgreSQL)", {
      error: error.message,
    });
  });

  return client;
}

/**
 * Dedicated ioredis connection required by BullMQ Workers and QueueEvents (maxRetriesPerRequest: null).
 */
export function createBullMqRedisConnection(redisUrl: string): Redis {
  const client = new Redis(redisUrl, {
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
    connectTimeout: 5000,
  });

  client.on("error", (error: Error) => {
    logger.warn("BullMQ Redis connection error", {
      error: error.message,
    });
  });

  return client;
}

export function getRedisClient(): Redis | null {
  if (!env.REDIS_URL || env.NODE_ENV === "test") {
    return null;
  }

  if (!redisSingleton) {
    redisSingleton = createRedisClient(env.REDIS_URL);
  }

  return redisSingleton;
}

export async function disconnectRedis(): Promise<void> {
  if (!redisSingleton) {
    return;
  }

  const client = redisSingleton;
  redisSingleton = null;

  try {
    await client.quit();
  } catch {
    client.disconnect();
  }
}
