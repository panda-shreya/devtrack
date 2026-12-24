# Day 39 — GitHub Actions CI/CD

## 1. Understand

On Day 39, we automate quality gates, unit/integration testing, Docker container builds, and end-to-end verification in GitHub Actions so regressions never reach `main`.

## 2. Files Created & Updated

- [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) — runs three coordinated jobs on `push` / `pull_request` to `main`:
  1. **`quality-and-node`**: checks formatting (`pnpm format:check`), ESLint (`pnpm lint`), `@devtrack/shared` + Prisma generation, TypeScript `typecheck`, all `apps/api` Jest tests, all `apps/web` tests, and production builds (`@devtrack/api`, `@devtrack/web`).
  2. **`ai-service`**: compiles Python bytecode and executes `pytest` in `services/ai`.
  3. **`docker-and-e2e`**: validates `docker compose config --quiet`, builds the Docker images, boots the full Compose stack with healthchecks, installs Playwright Chromium (`PLAYWRIGHT_CHANNEL=chromium`), runs `e2e/devtrack.spec.ts`, and tears down containers cleanly.
- [`.github/workflows/deploy.yml`](../.github/workflows/deploy.yml) — release CD pipeline triggered on `v*.*.*` version tags or manual `workflow_dispatch` (`staging` / `production`), publishing multi-stage images to `ghcr.io` via Docker Buildx and triggering configured service deploy webhooks.
- [`apps/web/playwright.config.ts`](../apps/web/playwright.config.ts) — supports `PLAYWRIGHT_CHANNEL=chromium` in CI runners alongside local Chrome.

## 3. Required Repository Secrets & Variables (for CD)

- `GITHUB_TOKEN` (built-in, `packages: write`) for GitHub Container Registry pushes.
- Optional secrets for [`deploy.yml`](../.github/workflows/deploy.yml): `API_DEPLOY_HOOK_URL`, `AI_DEPLOY_HOOK_URL`, `WEB_DEPLOY_HOOK_URL`.
- Optional repository variables: `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SOCKET_URL`, `NEXT_PUBLIC_APP_URL`.
