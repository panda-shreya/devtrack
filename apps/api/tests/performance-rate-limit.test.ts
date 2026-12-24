import { randomUUID } from "node:crypto";
import { describe, expect, it } from "@jest/globals";
import { API_ERROR_CODES } from "@devtrack/shared";
import request from "supertest";
import { createApp } from "../src/app.js";
import {
  bearerFor,
  InMemoryDevTrackStore,
  InMemoryIssueRepository,
  InMemoryProjectRepository,
  InMemoryWorkspaceMembershipResolver,
} from "./helpers/in-memory-repositories.js";

describe("Day 36 — Performance Guardrails, Pagination Bounds & Rate Limiting", () => {
  it("enforces bounded pagination limits on issue and project listings", async () => {
    const store = new InMemoryDevTrackStore();
    const wsId = randomUUID();
    const userId = randomUUID();
    store.seedWorkspace(wsId, [{ userId, role: "ADMIN" }]);

    const app = createApp({
      projectRepository: new InMemoryProjectRepository(store),
      issueRepository: new InMemoryIssueRepository(store),
      membershipResolver: new InMemoryWorkspaceMembershipResolver(store),
    });

    const overLimitIssues = await request(app)
      .get(`/api/v1/workspaces/${wsId}/issues?limit=500`)
      .set("Authorization", bearerFor(userId));
    expect(overLimitIssues.status).toBe(400);
    expect(overLimitIssues.body.error.code).toBe(API_ERROR_CODES.VALIDATION_ERROR);

    const zeroPage = await request(app)
      .get(`/api/v1/workspaces/${wsId}/projects?page=0`)
      .set("Authorization", bearerFor(userId));
    expect(zeroPage.status).toBe(400);
    expect(zeroPage.body.error.code).toBe(API_ERROR_CODES.VALIDATION_ERROR);
  });

  it("enforces HTTP 429 rate limiting with standard error envelope and no-store on auth routes", async () => {
    const app = createApp({
      rateLimitMax: 2,
      rateLimitWindowMs: 60_000,
    });

    const r1 = await request(app).get("/api/v1/health");
    const r2 = await request(app).get("/api/v1/health");
    const r3 = await request(app).get("/api/v1/health");

    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);
    expect(r3.status).toBe(429);
    expect(r3.body.success).toBe(false);
    expect(r3.body.error.code).toBe(API_ERROR_CODES.RATE_LIMIT_EXCEEDED);
    expect(typeof r3.body.meta.requestId).toBe("string");

    const authApp = createApp();
    const loginInvalid = await request(authApp)
      .post("/api/v1/auth/login")
      .send({ email: "bad", password: "123" });
    expect(loginInvalid.headers["cache-control"]).toBe("no-store");
  });
});
