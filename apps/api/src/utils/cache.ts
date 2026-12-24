import { env } from "../config/env.js";
import { logger } from "../config/logger.js";
import { getRedisClient } from "../config/redis.js";

export type CacheStatus = "HIT" | "MISS" | "BYPASS";

export interface CacheFetchResult<T> {
  value: T;
  cacheStatus: CacheStatus;
}

export interface CacheStore {
  get<T>(key: string): Promise<T | null>;
  set<T>(key: string, value: T, ttlSeconds: number): Promise<void>;
  del(...keys: string[]): Promise<void>;
  delByPrefix(prefix: string): Promise<void>;
  getOrSet<T>(
    key: string,
    ttlSeconds: number,
    loader: () => Promise<T>,
  ): Promise<CacheFetchResult<T>>;
  ping(): Promise<boolean>;
  quit(): Promise<void>;
}

/**
 * Narrow ioredis-compatible driver surface for unit testing SCAN & TTL behavior without TCP Redis.
 */
export interface RedisDriverLike {
  status?: string;
  connect?: () => Promise<void>;
  get(key: string): Promise<string | null>;
  set(key: string, value: string, expiryMode: "EX", time: number): Promise<unknown>;
  del(...keys: string[]): Promise<number>;
  scan(
    cursor: string | number,
    matchToken: "MATCH",
    pattern: string,
    countToken: "COUNT",
    count: number,
  ): Promise<[string, string[]]>;
  ping(): Promise<string>;
  quit(): Promise<unknown>;
}

/**
 * Production Redis cache-aside store failing open to PostgreSQL on transient errors.
 */
export class RedisCacheStore implements CacheStore {
  constructor(private readonly client: RedisDriverLike) {}

  private async ensureReady(): Promise<boolean> {
    if (this.client.status === "ready") {
      return true;
    }
    if (this.client.status === "wait" && this.client.connect) {
      try {
        await this.client.connect();
        return true;
      } catch {
        return false;
      }
    }
    return this.client.status === undefined;
  }

  async get<T>(key: string): Promise<T | null> {
    try {
      if (!(await this.ensureReady())) return null;
      const raw = await this.client.get(key);
      if (raw === null) return null;
      return JSON.parse(raw) as T;
    } catch (error) {
      logger.debug("Redis cache get failed open", {
        key,
        error: error instanceof Error ? error.message : String(error),
      });
      return null;
    }
  }

  async set<T>(key: string, value: T, ttlSeconds: number): Promise<void> {
    if (ttlSeconds <= 0) return;
    try {
      if (!(await this.ensureReady())) return;
      await this.client.set(key, JSON.stringify(value), "EX", Math.floor(ttlSeconds));
    } catch (error) {
      logger.debug("Redis cache set skipped", {
        key,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  async del(...keys: string[]): Promise<void> {
    const validKeys = keys.filter((k) => k.length > 0);
    if (validKeys.length === 0) return;
    try {
      if (!(await this.ensureReady())) return;
      await this.client.del(...validKeys);
    } catch (error) {
      logger.debug("Redis cache del skipped", {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  async delByPrefix(prefix: string): Promise<void> {
    if (!prefix) return;
    try {
      if (!(await this.ensureReady())) return;
      let cursor = "0";
      do {
        const [nextCursor, batch] = await this.client.scan(
          cursor,
          "MATCH",
          `${prefix}*`,
          "COUNT",
          100,
        );
        cursor = nextCursor;
        if (batch.length > 0) {
          await this.client.del(...batch);
        }
      } while (cursor !== "0");
    } catch (error) {
      logger.debug("Redis cache prefix invalidation skipped", {
        prefix,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  async getOrSet<T>(
    key: string,
    ttlSeconds: number,
    loader: () => Promise<T>,
  ): Promise<CacheFetchResult<T>> {
    const cached = await this.get<T>(key);
    if (cached !== null) {
      return { value: cached, cacheStatus: "HIT" };
    }

    const fresh = await loader();
    await this.set(key, fresh, ttlSeconds);
    return { value: fresh, cacheStatus: "MISS" };
  }

  async ping(): Promise<boolean> {
    try {
      if (!(await this.ensureReady())) return false;
      const reply = await this.client.ping();
      return reply === "PONG";
    } catch {
      return false;
    }
  }

  async quit(): Promise<void> {
    await this.client.quit();
  }
}

interface MemoryEntry {
  serialized: string;
  expiresAtMs: number;
}

/**
 * Deterministic TTL cache implementing full CacheStore semantics for tests & no-Redis dev runs.
 */
export class InMemoryCacheStore implements CacheStore {
  private readonly entries = new Map<string, MemoryEntry>();
  public hitCount = 0;
  public missCount = 0;

  constructor(private readonly nowMs: () => number = () => Date.now()) {}

  get size(): number {
    return this.entries.size;
  }

  async get<T>(key: string): Promise<T | null> {
    const entry = this.entries.get(key);
    if (!entry) return null;

    if (this.nowMs() >= entry.expiresAtMs) {
      this.entries.delete(key);
      return null;
    }

    return JSON.parse(entry.serialized) as T;
  }

  async set<T>(key: string, value: T, ttlSeconds: number): Promise<void> {
    if (ttlSeconds <= 0) return;
    this.entries.set(key, {
      serialized: JSON.stringify(value),
      expiresAtMs: this.nowMs() + ttlSeconds * 1000,
    });
  }

  async del(...keys: string[]): Promise<void> {
    for (const key of keys) {
      this.entries.delete(key);
    }
  }

  async delByPrefix(prefix: string): Promise<void> {
    for (const key of Array.from(this.entries.keys())) {
      if (key.startsWith(prefix)) {
        this.entries.delete(key);
      }
    }
  }

  async getOrSet<T>(
    key: string,
    ttlSeconds: number,
    loader: () => Promise<T>,
  ): Promise<CacheFetchResult<T>> {
    const cached = await this.get<T>(key);
    if (cached !== null) {
      this.hitCount += 1;
      return { value: cached, cacheStatus: "HIT" };
    }

    this.missCount += 1;
    const fresh = await loader();
    await this.set(key, fresh, ttlSeconds);
    return { value: fresh, cacheStatus: "MISS" };
  }

  async ping(): Promise<boolean> {
    return true;
  }

  async quit(): Promise<void> {
    this.entries.clear();
  }
}

export class NoopCacheStore implements CacheStore {
  async get<T>(): Promise<T | null> {
    return null;
  }

  async set(): Promise<void> {}

  async del(): Promise<void> {}

  async delByPrefix(): Promise<void> {}

  async getOrSet<T>(
    _key: string,
    _ttlSeconds: number,
    loader: () => Promise<T>,
  ): Promise<CacheFetchResult<T>> {
    return {
      value: await loader(),
      cacheStatus: "BYPASS",
    };
  }

  async ping(): Promise<boolean> {
    return false;
  }

  async quit(): Promise<void> {}
}

export function createDefaultCacheStore(): CacheStore {
  if (env.NODE_ENV === "test") {
    return new NoopCacheStore();
  }
  const client = getRedisClient();
  return client ? new RedisCacheStore(client) : new NoopCacheStore();
}
