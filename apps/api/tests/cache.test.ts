import { randomUUID } from "node:crypto";
import { describe, expect, it } from "@jest/globals";
import request from "supertest";
import { createApp } from "../src/app.js";
import { InMemoryCacheStore, RedisCacheStore, type RedisDriverLike } from "../src/utils/cache.js";
import { cacheKeys } from "../src/utils/cache-keys.js";
import {
  bearerFor,
  InMemoryActivityRepository,
  InMemoryDevTrackStore,
  InMemoryIssueRepository,
  InMemoryProjectRepository,
  InMemoryWorkspaceMembershipResolver,
} from "./helpers/in-memory-repositories.js";

class FakeRedisDriver implements RedisDriverLike {
  public status = "ready";
  public readonly store = new Map<string, { value: string; ttl: number }>();
  public readonly calls: string[] = [];
  public failAll = false;

  async get(key: string): Promise<string | null> {
    this.calls.push(`GET:${key}`);
    if (this.failAll) throw new Error("ECONNREFUSED 127.0.0.1:6379");
    return this.store.get(key)?.value ?? null;
  }

  async set(key: string, value: string, _expiryMode: "EX", time: number): Promise<string> {
    this.calls.push(`SET:${key}:${time}`);
    if (this.failAll) throw new Error("ECONNREFUSED 127.0.0.1:6379");
    this.store.set(key, { value, ttl: time });
    return "OK";
  }

  async del(...keys: string[]): Promise<number> {
    this.calls.push(`DEL:${keys.join(",")}`);
    if (this.failAll) throw new Error("ECONNREFUSED 127.0.0.1:6379");
    let removed = 0;
    for (const k of keys) {
      if (this.store.delete(k)) removed += 1;
    }
    return removed;
  }

  async scan(
    cursor: string | number,
    _matchToken: "MATCH",
    pattern: string,
    _countToken: "COUNT",
    _count: number,
  ): Promise<[string, string[]]> {
    if (this.failAll) throw new Error("ECONNREFUSED 127.0.0.1:6379");
    const prefix = pattern.endsWith("*") ? pattern.slice(0, -1) : pattern;
    const matched = Array.from(this.store.keys()).filter((k) => k.startsWith(prefix));
    const idx = Number(cursor);
    if (idx === 0 && matched.length > 1) {
      return ["1", matched.slice(0, 1)];
    }
    return ["0", idx === 0 ? matched : matched.slice(0)];
  }

  async ping(): Promise<string> {
    return this.failAll ? "" : "PONG";
  }

  async quit(): Promise<string> {
    return "OK";
  }
}

describe("Day 29 — Redis Caching & Cache-Aside Invalidation", () => {
  it("RedisCacheStore supports cache-aside, paginated SCAN deletion, and fails open on outages", async () => {
    const driver = new FakeRedisDriver();
    const cache = new RedisCacheStore(driver);

    await cache.set("projects:workspace_a:page1", { count: 1 }, 45);
    await cache.set("projects:workspace_a:page2", { count: 2 }, 45);
    await cache.set("projects:workspace_b:page1", { count: 9 }, 45);

    const hit = await cache.getOrSet("projects:workspace_a:page1", 45, async () => ({ count: 99 }));
    expect(hit.cacheStatus).toBe("HIT");
    expect(hit.value.count).toBe(1);

    await cache.delByPrefix("projects:workspace_a:");
    expect(await cache.get("projects:workspace_a:page1")).toBeNull();
    expect(await cache.get("projects:workspace_a:page2")).toBeNull();
    // Other workspace cache keys stay untouched
    expect(await cache.get<{ count: number }>("projects:workspace_b:page1")).toEqual({ count: 9 });

    // Simulated Redis outage falls back cleanly to loader without throwing
    driver.failAll = true;
    const fallback = await cache.getOrSet("dashboard:workspace_a", 60, async () => ({ ok: true }));
    expect(fallback.cacheStatus).toBe("MISS");
    expect(fallback.value.ok).toBe(true);
  });

  it("InMemoryCacheStore expires entries deterministically after TTL", async () => {
    let clockMs = 1_000_000;
    const cache = new InMemoryCacheStore(() => clockMs);

    const first = await cache.getOrSet("dashboard:workspace_1", 60, async () => ({
      openIssues: 3,
    }));
    expect(first.cacheStatus).toBe("MISS");

    clockMs += 30_000;
    const second = await cache.getOrSet("dashboard:workspace_1", 60, async () => ({
      openIssues: 99,
    }));
    expect(second.cacheStatus).toBe("HIT");
    expect(second.value.openIssues).toBe(3);

    clockMs += 31_000; // past 60s TTL
    const expired = await cache.getOrSet("dashboard:workspace_1", 60, async () => ({
      openIssues: 5,
    }));
    expect(expired.cacheStatus).toBe("MISS");
    expect(expired.value.openIssues).toBe(5);
  });

  it("caches workspace dashboard & projects with X-Cache headers and invalidates on writes", async () => {
    const store = new InMemoryDevTrackStore();
    const cache = new InMemoryCacheStore();
    const workspaceA = randomUUID();
    const workspaceB = randomUUID();
    const adminA = randomUUID();
    const adminB = randomUUID();

    store.seedWorkspace(workspaceA, [{ userId: adminA, role: "ADMIN" }]);
    store.seedWorkspace(workspaceB, [{ userId: adminB, role: "ADMIN" }]);

    const app = createApp({
      membershipResolver: new InMemoryWorkspaceMembershipResolver(store),
      projectRepository: new InMemoryProjectRepository(store),
      issueRepository: new InMemoryIssueRepository(store),
      activityRepository: new InMemoryActivityRepository(store),
      cacheStore: cache,
    });

    const projectRes = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/projects`)
      .set("Authorization", bearerFor(adminA))
      .send({ name: "Core API", key: "CORE" });
    const projectId = projectRes.body.data.id as string;

    // 1. Dashboard summary caches on second read (MISS -> HIT)
    const dashMiss = await request(app)
      .get(`/api/v1/workspaces/${workspaceA}/dashboard`)
      .set("Authorization", bearerFor(adminA));
    expect(dashMiss.status).toBe(200);
    expect(dashMiss.headers["x-cache"]).toBe("MISS");
    expect(dashMiss.body.data.totalProjects).toBe(1);
    expect(dashMiss.body.data.openIssues).toBe(0);
    expect(await cache.get(cacheKeys.dashboard(workspaceA))).not.toBeNull();

    const dashHit = await request(app)
      .get(`/api/v1/workspaces/${workspaceA}/dashboard`)
      .set("Authorization", bearerFor(adminA));
    expect(dashHit.status).toBe(200);
    expect(dashHit.headers["x-cache"]).toBe("HIT");

    // Non-member cannot read workspace A cached dashboard
    const forbiddenDash = await request(app)
      .get(`/api/v1/workspaces/${workspaceA}/dashboard`)
      .set("Authorization", bearerFor(adminB));
    expect(forbiddenDash.status).toBe(403);

    // 2. Project list & detail also hit cache cleanly
    const projList1 = await request(app)
      .get(`/api/v1/workspaces/${workspaceA}/projects`)
      .set("Authorization", bearerFor(adminA));
    expect(projList1.headers["x-cache"]).toBe("MISS");

    const projList2 = await request(app)
      .get(`/api/v1/workspaces/${workspaceA}/projects`)
      .set("Authorization", bearerFor(adminA));
    expect(projList2.headers["x-cache"]).toBe("HIT");

    // 3. Creating an issue immediately invalidates dashboard + project list caches
    const createdIssue = await request(app)
      .post(`/api/v1/workspaces/${workspaceA}/issues`)
      .set("Authorization", bearerFor(adminA))
      .send({
        projectId,
        title: "Verify Redis cache invalidation",
        type: "BUG",
        status: "TODO",
      });
    expect(createdIssue.status).toBe(201);

    const dashAfterWrite = await request(app)
      .get(`/api/v1/workspaces/${workspaceA}/dashboard`)
      .set("Authorization", bearerFor(adminA));
    expect(dashAfterWrite.status).toBe(200);
    expect(dashAfterWrite.headers["x-cache"]).toBe("MISS");
    expect(dashAfterWrite.body.data.openIssues).toBe(1);
    expect(dashAfterWrite.body.data.totalIssues).toBe(1);

    // Subsequent read is HIT again
    const dashSecondHit = await request(app)
      .get(`/api/v1/workspaces/${workspaceA}/dashboard`)
      .set("Authorization", bearerFor(adminA));
    expect(dashSecondHit.headers["x-cache"]).toBe("HIT");

    // Mutating workspace B does NOT evict workspace A's cached dashboard
    await request(app)
      .post(`/api/v1/workspaces/${workspaceB}/projects`)
      .set("Authorization", bearerFor(adminB))
      .send({ name: "Tenant B Project", key: "TENB" });

    const dashStillCached = await request(app)
      .get(`/api/v1/workspaces/${workspaceA}/dashboard`)
      .set("Authorization", bearerFor(adminA));
    expect(dashStillCached.headers["x-cache"]).toBe("HIT");
  });
});
