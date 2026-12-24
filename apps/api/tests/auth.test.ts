import { describe, expect, it, beforeEach } from "@jest/globals";
import { API_ERROR_CODES } from "@devtrack/shared";
import jwt from "jsonwebtoken";
import request from "supertest";
import { createApp } from "../src/app.js";
import { env } from "../src/config/env.js";
import { REFRESH_COOKIE_NAME } from "../src/modules/auth/token-utils.js";
import { InMemoryAuthRepository, InMemoryDevTrackStore } from "./helpers/in-memory-repositories.js";

function extractCookieValue(setCookieHeader: string[] | undefined, cookieName: string): string {
  const matched = setCookieHeader?.find((entry) => entry.startsWith(`${cookieName}=`));
  if (!matched) {
    return "";
  }
  const valuePart = matched.split(";")[0] ?? "";
  return valuePart.slice(`${cookieName}=`.length);
}

describe("Authentication API (/api/v1/auth)", () => {
  let store: InMemoryDevTrackStore;
  let app: ReturnType<typeof createApp>;

  beforeEach(() => {
    store = new InMemoryDevTrackStore();
    app = createApp({
      authRepository: new InMemoryAuthRepository(store),
      authRateLimitMax: 50,
    });
  });

  it("registers a user with bcrypt password hashing, returns JWT + HttpOnly refresh cookie, and rejects duplicates", async () => {
    const weakPassword = await request(app).post("/api/v1/auth/register").send({
      name: "Shreya",
      email: "shreya@devtrack.io",
      password: "weak",
    });
    expect(weakPassword.status).toBe(400);
    expect(weakPassword.body.error.code).toBe(API_ERROR_CODES.VALIDATION_ERROR);

    const registered = await request(app).post("/api/v1/auth/register").send({
      name: "Shreya Dev",
      email: "Shreya@DevTrack.io",
      password: "StrongPassword123",
    });

    expect(registered.status).toBe(201);
    expect(registered.body.data.user).toMatchObject({
      email: "shreya@devtrack.io",
      name: "Shreya Dev",
    });
    expect(registered.body.data.user.passwordHash).toBeUndefined();
    expect(typeof registered.body.data.accessToken).toBe("string");

    const cookies = registered.headers["set-cookie"] as string[] | undefined;
    const refreshCookieEntry = cookies?.find((c) => c.startsWith(`${REFRESH_COOKIE_NAME}=`));
    expect(refreshCookieEntry).toBeDefined();
    expect(refreshCookieEntry).toContain("HttpOnly");
    expect(refreshCookieEntry).toContain("SameSite=Lax");
    expect(refreshCookieEntry).toContain("Path=/api/v1/auth");

    const storedUser = Array.from(store.users.values())[0];
    expect(storedUser?.passwordHash).not.toBe("StrongPassword123");
    expect(storedUser?.passwordHash).toMatch(/^\$2[ab]\$/);

    // Refresh tokens stored in DB are SHA-256 hex digests, never raw cookie values
    const rawCookie = extractCookieValue(cookies, REFRESH_COOKIE_NAME);
    const storedToken = Array.from(store.refreshTokens.values())[0];
    expect(storedToken?.tokenHash).not.toBe(rawCookie);
    expect(storedToken?.tokenHash).toMatch(/^[a-f0-9]{64}$/);

    const duplicate = await request(app).post("/api/v1/auth/register").send({
      name: "Another Shreya",
      email: "shreya@devtrack.io",
      password: "StrongPassword123",
    });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe(API_ERROR_CODES.CONFLICT_DUPLICATE);
  });

  it("logs in valid credentials and returns consistent 401 errors on bad email or password", async () => {
    await request(app).post("/api/v1/auth/register").send({
      name: "Rahul",
      email: "rahul@devtrack.io",
      password: "Password123",
    });

    const wrongEmail = await request(app).post("/api/v1/auth/login").send({
      email: "unknown@devtrack.io",
      password: "Password123",
    });
    const wrongPassword = await request(app).post("/api/v1/auth/login").send({
      email: "rahul@devtrack.io",
      password: "WrongPassword123",
    });

    expect(wrongEmail.status).toBe(401);
    expect(wrongPassword.status).toBe(401);
    expect(wrongEmail.body.error.message).toBe(wrongPassword.body.error.message);

    const loggedIn = await request(app).post("/api/v1/auth/login").send({
      email: "RAHUL@devtrack.io",
      password: "Password123",
    });

    expect(loggedIn.status).toBe(200);
    expect(typeof loggedIn.body.data.accessToken).toBe("string");
    expect(loggedIn.body.data.user.email).toBe("rahul@devtrack.io");
  });

  it("protects /auth/me and distinguishes invalid vs expired JWT tokens", async () => {
    const reg = await request(app).post("/api/v1/auth/register").send({
      name: "Ananya",
      email: "ananya@devtrack.io",
      password: "Password123",
    });
    const accessToken = reg.body.data.accessToken as string;
    const userId = reg.body.data.user.id as string;

    const missing = await request(app).get("/api/v1/auth/me");
    expect(missing.status).toBe(401);
    expect(missing.body.error.code).toBe(API_ERROR_CODES.UNAUTHORIZED);

    const malformed = await request(app)
      .get("/api/v1/auth/me")
      .set("Authorization", "Bearer tampered.jwt.token");
    expect(malformed.status).toBe(401);
    expect(malformed.body.error.code).toBe(API_ERROR_CODES.UNAUTHORIZED);

    const expiredJwt = jwt.sign(
      { email: "ananya@devtrack.io", name: "Ananya" },
      env.jwtAccessSecret,
      {
        subject: userId,
        issuer: "devtrack-api",
        expiresIn: -10,
      },
    );
    const expired = await request(app)
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${expiredJwt}`);
    expect(expired.status).toBe(401);
    expect(expired.body.error.code).toBe(API_ERROR_CODES.TOKEN_EXPIRED);

    const profile = await request(app)
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${accessToken}`);
    expect(profile.status).toBe(200);
    expect(profile.body.data.user.email).toBe("ananya@devtrack.io");
    expect(profile.body.data.user.passwordHash).toBeUndefined();
  });

  it("rotates refresh tokens and revokes the entire token family if an old refresh token is replayed", async () => {
    const loginRes = await request(app).post("/api/v1/auth/register").send({
      name: "Vikram",
      email: "vikram@devtrack.io",
      password: "Password123",
    });

    const initialCookie = extractCookieValue(
      loginRes.headers["set-cookie"] as string[] | undefined,
      REFRESH_COOKIE_NAME,
    );
    expect(initialCookie.length).toBeGreaterThan(20);

    const refreshRes = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", [`${REFRESH_COOKIE_NAME}=${initialCookie}`]);

    expect(refreshRes.status).toBe(200);
    const rotatedCookie = extractCookieValue(
      refreshRes.headers["set-cookie"] as string[] | undefined,
      REFRESH_COOKIE_NAME,
    );
    expect(rotatedCookie).not.toBe(initialCookie);
    expect(typeof refreshRes.body.data.accessToken).toBe("string");

    // Replaying the revoked initial token must trigger family revocation
    const replayRes = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", [`${REFRESH_COOKIE_NAME}=${initialCookie}`]);
    expect(replayRes.status).toBe(401);
    expect(replayRes.body.error.code).toBe(API_ERROR_CODES.TOKEN_EXPIRED);

    // Even the previously legitimate rotated token in the compromised family is now revoked
    const afterCompromise = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", [`${REFRESH_COOKIE_NAME}=${rotatedCookie}`]);
    expect(afterCompromise.status).toBe(401);
  });

  it("supports single-session logout and logout-all session invalidation", async () => {
    await request(app).post("/api/v1/auth/register").send({
      name: "Kiran",
      email: "kiran@devtrack.io",
      password: "Password123",
    });

    const session1 = await request(app).post("/api/v1/auth/login").send({
      email: "kiran@devtrack.io",
      password: "Password123",
    });
    const session2 = await request(app).post("/api/v1/auth/login").send({
      email: "kiran@devtrack.io",
      password: "Password123",
    });

    const cookie1 = extractCookieValue(
      session1.headers["set-cookie"] as string[] | undefined,
      REFRESH_COOKIE_NAME,
    );
    const cookie2 = extractCookieValue(
      session2.headers["set-cookie"] as string[] | undefined,
      REFRESH_COOKIE_NAME,
    );
    const accessToken2 = session2.body.data.accessToken as string;

    const logout1 = await request(app)
      .post("/api/v1/auth/logout")
      .set("Cookie", [`${REFRESH_COOKIE_NAME}=${cookie1}`]);
    expect(logout1.status).toBe(200);

    const refresh1AfterLogout = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", [`${REFRESH_COOKIE_NAME}=${cookie1}`]);
    expect(refresh1AfterLogout.status).toBe(401);

    // Session 2 still works until logout-all
    const logoutAll = await request(app)
      .post("/api/v1/auth/logout-all")
      .set("Authorization", `Bearer ${accessToken2}`);
    expect(logoutAll.status).toBe(200);

    const refresh2AfterLogoutAll = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", [`${REFRESH_COOKIE_NAME}=${cookie2}`]);
    expect(refresh2AfterLogoutAll.status).toBe(401);
  });

  it("enforces dedicated authentication rate limiting", async () => {
    const strictApp = createApp({
      authRepository: new InMemoryAuthRepository(store),
      authRateLimitMax: 2,
      authRateLimitWindowMs: 60000,
    });

    const first = await request(strictApp)
      .post("/api/v1/auth/login")
      .send({ email: "a@b.com", password: "Password123" });
    const second = await request(strictApp)
      .post("/api/v1/auth/login")
      .send({ email: "a@b.com", password: "Password123" });
    const third = await request(strictApp)
      .post("/api/v1/auth/login")
      .send({ email: "a@b.com", password: "Password123" });

    expect(first.status).toBe(401);
    expect(second.status).toBe(401);
    expect(third.status).toBe(429);
    expect(third.body.error.code).toBe(API_ERROR_CODES.RATE_LIMIT_EXCEEDED);
  });
});
