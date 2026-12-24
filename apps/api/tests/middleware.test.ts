import { API_ERROR_CODES } from "@devtrack/shared";
import { describe, expect, it } from "@jest/globals";
import request from "supertest";
import { z } from "zod";
import { createApp } from "../src/app.js";
import { parseEnv } from "../src/config/env.js";
import { validateRequest } from "../src/middleware/validate.js";
import { sendCreated } from "../src/utils/api-response.js";
import { ForbiddenError } from "../src/utils/errors.js";

describe("Environment configuration validation", () => {
  it("parses development defaults and splits comma-separated CORS origins", () => {
    const config = parseEnv({
      NODE_ENV: "development",
      CORS_ORIGIN: "http://localhost:3000, https://app.devtrack.dev",
    });

    expect(config.PORT).toBe(4000);
    expect(config.corsOrigins).toEqual(["http://localhost:3000", "https://app.devtrack.dev"]);
    expect(config.resolvedLogLevel).toBe("info");
  });

  it("rejects production config missing required database or JWT secrets", () => {
    expect(() =>
      parseEnv({
        NODE_ENV: "production",
        PORT: "4000",
      }),
    ).toThrow(/DATABASE_URL/);
  });

  it("rejects development placeholder secrets and insecure cross-site cookie flags in production", () => {
    expect(() =>
      parseEnv({
        NODE_ENV: "production",
        DATABASE_URL: "postgresql://user:pass@db.example.com:5432/devtrack?sslmode=require",
        REDIS_URL: "rediss://default:pass@redis.example.com:6379",
        JWT_ACCESS_SECRET: "replace_with_at_least_32_char_random_access_secret",
        JWT_REFRESH_SECRET: "prod_refresh_secret_with_more_than_32_chars_random",
        AI_SERVICE_SECRET: "prod_ai_secret_with_more_than_32_chars_random",
      }),
    ).toThrow(/placeholder/i);

    expect(() =>
      parseEnv({
        NODE_ENV: "production",
        COOKIE_SAME_SITE: "none",
        COOKIE_SECURE: "false",
        DATABASE_URL: "postgresql://user:pass@db.example.com:5432/devtrack?sslmode=require",
        REDIS_URL: "rediss://default:pass@redis.example.com:6379",
        JWT_ACCESS_SECRET: "prod_access_secret_with_more_than_32_chars_random",
        JWT_REFRESH_SECRET: "prod_refresh_secret_with_more_than_32_chars_random",
        AI_SERVICE_SECRET: "prod_ai_secret_with_more_than_32_chars_random",
      }),
    ).toThrow(/COOKIE_SECURE/);
  });

  it("requires S3 settings when ATTACHMENT_STORAGE_DRIVER=s3 in production and defaults to cross-site secure cookies", () => {
    expect(() =>
      parseEnv({
        NODE_ENV: "production",
        ATTACHMENT_STORAGE_DRIVER: "s3",
        DATABASE_URL: "postgresql://user:pass@db.example.com:5432/devtrack?sslmode=require",
        REDIS_URL: "rediss://default:pass@redis.example.com:6379",
        JWT_ACCESS_SECRET: "prod_access_secret_with_more_than_32_chars_random",
        JWT_REFRESH_SECRET: "prod_refresh_secret_with_more_than_32_chars_random",
        AI_SERVICE_SECRET: "prod_ai_secret_with_more_than_32_chars_random",
      }),
    ).toThrow(/S3_ENDPOINT/);

    const validProd = parseEnv({
      NODE_ENV: "production",
      CORS_ORIGIN: "https://app.devtrack.example.com",
      ATTACHMENT_STORAGE_DRIVER: "s3",
      S3_ENDPOINT: "https://r2.example.com",
      S3_BUCKET: "devtrack-prod",
      S3_ACCESS_KEY: "prod_key_id",
      S3_SECRET_KEY: "prod_secret_key",
      DATABASE_URL: "postgresql://user:pass@db.example.com:5432/devtrack?sslmode=require",
      REDIS_URL: "rediss://default:pass@redis.example.com:6379",
      JWT_ACCESS_SECRET: "prod_access_secret_with_more_than_32_chars_random",
      JWT_REFRESH_SECRET: "prod_refresh_secret_with_more_than_32_chars_random",
      AI_SERVICE_SECRET: "prod_ai_secret_with_more_than_32_chars_random",
    });

    expect(validProd.resolvedCookieSameSite).toBe("none");
    expect(validProd.resolvedCookieSecure).toBe(true);
    expect(validProd.TRUST_PROXY).toBe(1);
  });
});

describe("Express core middleware & error handling", () => {
  it("returns 404 RESOURCE_NOT_FOUND envelope on unknown routes", async () => {
    const app = createApp();
    const res = await request(app).get("/api/v1/does-not-exist");

    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe(API_ERROR_CODES.RESOURCE_NOT_FOUND);
    expect(res.body.meta.requestId).toMatch(/^req_/);
  });

  it("validates request bodies with Zod and strips unknown fields", async () => {
    const app = createApp({
      registerExtraRoutes(router) {
        const schema = z.object({
          name: z.string().min(3),
        });
        router.post("/test-validate", validateRequest({ body: schema }), (req, res) => {
          sendCreated(req, res, req.body);
        });
      },
    });

    const invalidRes = await request(app).post("/api/v1/test-validate").send({ name: "ab" });
    expect(invalidRes.status).toBe(400);
    expect(invalidRes.body.success).toBe(false);
    expect(invalidRes.body.error.code).toBe(API_ERROR_CODES.VALIDATION_ERROR);
    expect(invalidRes.body.error.details[0]).toMatchObject({ field: "name" });

    const validRes = await request(app)
      .post("/api/v1/test-validate")
      .send({ name: "DevTrack", maliciousExtra: true });
    expect(validRes.status).toBe(201);
    expect(validRes.body.data).toEqual({ name: "DevTrack" });
  });

  it("handles malformed JSON bodies with 400 VALIDATION_ERROR", async () => {
    const app = createApp();
    const res = await request(app)
      .post("/api/v1/health")
      .set("Content-Type", "application/json")
      .send("{bad-json");

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe(API_ERROR_CODES.VALIDATION_ERROR);
  });

  it("maps operational AppError cleanly and hides internal exception details", async () => {
    const app = createApp({
      registerExtraRoutes(router) {
        router.get("/test-forbidden", (_req, _res, next) => {
          next(new ForbiddenError("Workspace access denied"));
        });
        router.get("/test-crash", () => {
          throw new Error("Sensitive DB connection string leak");
        });
      },
    });

    const forbidden = await request(app).get("/api/v1/test-forbidden");
    expect(forbidden.status).toBe(403);
    expect(forbidden.body.error.code).toBe(API_ERROR_CODES.FORBIDDEN_INSUFFICIENT_ROLE);
    expect(forbidden.body.error.message).toBe("Workspace access denied");

    const crash = await request(app).get("/api/v1/test-crash");
    expect(crash.status).toBe(500);
    expect(crash.body.error.code).toBe(API_ERROR_CODES.INTERNAL_SERVER_ERROR);
    expect(crash.body.error.message).toBe("An unexpected internal error occurred");
    expect(JSON.stringify(crash.body)).not.toContain("Sensitive DB connection string leak");
  });

  it("enforces CORS origin allowlist", async () => {
    const app = createApp({ corsOrigins: ["http://localhost:3000"] });

    const allowed = await request(app).get("/api/v1/health").set("Origin", "http://localhost:3000");
    expect(allowed.headers["access-control-allow-origin"]).toBe("http://localhost:3000");

    const blocked = await request(app)
      .get("/api/v1/health")
      .set("Origin", "https://malicious.example");
    expect(blocked.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("enforces rate limiting and returns 429 RATE_LIMIT_EXCEEDED envelope", async () => {
    const app = createApp({ rateLimitMax: 2, rateLimitWindowMs: 60000 });

    const r1 = await request(app).get("/api/v1/health");
    const r2 = await request(app).get("/api/v1/health");
    const r3 = await request(app).get("/api/v1/health");

    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);
    expect(r3.status).toBe(429);
    expect(r3.body.success).toBe(false);
    expect(r3.body.error.code).toBe(API_ERROR_CODES.RATE_LIMIT_EXCEEDED);
  });
});
