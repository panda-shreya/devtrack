import { describe, expect, it } from "@jest/globals";
import request from "supertest";
import { createApp } from "../src/app.js";

describe("Health endpoints", () => {
  it("GET /health returns 200 OK with service metadata and X-Request-Id", async () => {
    const app = createApp();
    const response = await request(app).get("/health");

    expect(response.status).toBe(200);
    expect(response.headers["x-request-id"]).toMatch(/^req_/);
    expect(response.body).toMatchObject({
      service: "devtrack-api",
      status: "ok",
      version: "0.1.0",
    });
    expect(typeof response.body.timestamp).toBe("string");
    expect(typeof response.body.uptimeSeconds).toBe("number");
  });

  it("GET /api/v1/health returns standard success envelope", async () => {
    const app = createApp();
    const response = await request(app)
      .get("/api/v1/health")
      .set("X-Request-Id", "req_custom_trace_123");

    expect(response.status).toBe(200);
    expect(response.headers["x-request-id"]).toBe("req_custom_trace_123");
    expect(response.body.success).toBe(true);
    expect(response.body.meta).toEqual({ requestId: "req_custom_trace_123" });
    expect(response.body.data).toMatchObject({
      service: "devtrack-api",
      status: "ok",
    });
  });

  it("GET /health/ready returns 200 when dependencies succeed and 503 when degraded", async () => {
    const healthyApp = createApp({
      readinessProbe: async () => ({ postgres: "ok", redis: "ok" }),
    });
    const okRes = await request(healthyApp).get("/health/ready");
    expect(okRes.status).toBe(200);
    expect(okRes.body).toMatchObject({
      status: "ready",
      checks: { postgres: "ok", redis: "ok" },
    });

    const degradedApp = createApp({
      readinessProbe: async () => ({ postgres: "error", redis: "ok" }),
    });
    const errRes = await request(degradedApp).get("/health/ready");
    expect(errRes.status).toBe(503);
    expect(errRes.body).toMatchObject({
      status: "degraded",
      checks: { postgres: "error", redis: "ok" },
    });
  });
});
