#!/usr/bin/env node
/**
 * Post-deployment verification script for DevTrack (Day 41).
 * Usage:
 *   WEB_URL=https://devtrack.vercel.app \
 *   API_URL=https://devtrack-api.onrender.com \
 *   AI_URL=https://devtrack-ai.onrender.com \
 *   node infra/deployment/verify-deployment.mjs
 */
import assert from "node:assert/strict";

const WEB_URL = (process.env.WEB_URL ?? "http://127.0.0.1:3000").replace(/\/$/, "");
const API_URL = (process.env.API_URL ?? "http://127.0.0.1:4000").replace(/\/$/, "");
const AI_URL = (process.env.AI_URL ?? "http://127.0.0.1:8000").replace(/\/$/, "");

async function expectJsonOk(url, label) {
  const res = await fetch(url);
  assert.equal(res.status, 200, `${label} expected HTTP 200 from ${url}, got ${res.status}`);
  return res.json();
}

async function main() {
  console.log("Verifying DevTrack deployment endpoints...");
  console.log({ WEB_URL, API_URL, AI_URL });

  // 1. Public Web routes & health
  const webHealth = await expectJsonOk(`${WEB_URL}/api/health`, "Web health");
  assert.equal(webHealth.status, "ok", "Web health status should be ok");

  for (const path of ["/", "/demo", "/login", "/register"]) {
    const pageRes = await fetch(`${WEB_URL}${path}`);
    assert.equal(pageRes.status, 200, `Web route ${path} should return 200`);
  }

  // 2. Express API liveness & PostgreSQL/Redis readiness
  const apiLive = await expectJsonOk(`${API_URL}/health`, "API liveness");
  assert.equal(apiLive.status, "ok");

  const apiReady = await expectJsonOk(`${API_URL}/health/ready`, "API readiness");
  assert.equal(apiReady.status, "ready", "API readiness should report ready");
  assert.notEqual(apiReady.checks?.postgres, "error", "Postgres readiness check failed");
  assert.notEqual(apiReady.checks?.redis, "error", "Redis readiness check failed");

  // 3. FastAPI AI health
  const aiHealth = await expectJsonOk(`${AI_URL}/health`, "AI service health");
  assert.equal(aiHealth.status, "ok");

  // 4. CORS preflight + auth registration & workspace round-trip
  const corsPreflight = await fetch(`${API_URL}/api/v1/health`, {
    method: "OPTIONS",
    headers: {
      Origin: WEB_URL,
      "Access-Control-Request-Method": "GET",
    },
  });
  const allowedOrigin = corsPreflight.headers.get("access-control-allow-origin");
  assert.equal(
    allowedOrigin,
    WEB_URL,
    `CORS preflight expected Allow-Origin=${WEB_URL}, got ${String(allowedOrigin)}`,
  );

  const suffix = Date.now().toString(36);
  const email = `deploy-verify-${suffix}@devtrack.io`;
  const regRes = await fetch(`${API_URL}/api/v1/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: WEB_URL },
    body: JSON.stringify({
      name: "Deployment Verifier",
      email,
      password: "Password123!",
    }),
  });
  assert.equal(regRes.status, 201, `Registration smoke check expected 201, got ${regRes.status}`);
  const regJson = await regRes.json();
  const token = regJson?.data?.accessToken;
  assert.ok(typeof token === "string" && token.length > 10, "Missing JWT accessToken");

  const wsRes = await fetch(`${API_URL}/api/v1/workspaces`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      Origin: WEB_URL,
    },
    body: JSON.stringify({ name: `Verify ${suffix}` }),
  });
  assert.equal(
    wsRes.status,
    201,
    `Workspace creation smoke check expected 201, got ${wsRes.status}`,
  );

  console.log("All DevTrack deployment smoke checks passed.");
}

main().catch((error) => {
  console.error("Deployment verification failed:", error);
  process.exit(1);
});
