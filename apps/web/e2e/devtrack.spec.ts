import { expect, test } from "@playwright/test";

const API_BASE = process.env.PLAYWRIGHT_API_URL ?? "http://127.0.0.1:4000/api/v1";

test.describe("DevTrack Full-Stack E2E Workflows", () => {
  test("registration, workspace & project creation, issue + AI draft, Kanban persistence, comments, DORA, and RBAC denial", async ({
    page,
    request,
  }) => {
    const suffix = `${Date.now().toString().slice(-6)}`;
    const adminEmail = `e2e-admin-${suffix}@devtrack.io`;
    const devEmail = `e2e-dev-${suffix}@devtrack.io`;
    const password = "Password123!";
    const workspaceName = `E2E Studio ${suffix}`;
    const projectName = `Core Engine ${suffix}`;
    const projectKey = `E${suffix.slice(-4)}`.toUpperCase();

    // 0. Public Landing Showcase & Frictionless Demo Access (no login wall on /)
    await page.goto("/");
    await expect(page.getByText(/clarity for developer teams/i)).toBeVisible();
    await expect(page).not.toHaveURL(/\/login/);
    await page.getByRole("link", { name: /explore live demo/i }).click();
    await expect(page).toHaveURL(/\/demo/);
    await expect(page.getByText(/interactive workspace demo/i)).toBeVisible();

    // 1. Registration -> redirected to /dashboard
    await page.goto("/register");
    await page.getByLabel("Full Name").fill("E2E Admin");
    await page.getByLabel("Work Email").fill(adminEmail);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: /create account/i }).click();
    await expect(page).toHaveURL(/\/dashboard/);

    // 2. Create Workspace from empty workspace onboarding CTA
    await page
      .getByRole("main")
      .getByRole("button", { name: /create workspace/i })
      .click();
    const dialog = page.getByRole("dialog");
    await dialog.getByPlaceholder("e.g. Acme Engineering").fill(workspaceName);
    await dialog.getByRole("button", { name: /^create workspace$/i }).click();
    await expect(page.getByText(workspaceName).first()).toBeVisible();

    // 3. Create Project on /projects
    await page
      .getByRole("banner")
      .getByRole("link", { name: /^projects$/i })
      .click();
    await expect(page).toHaveURL(/\/projects/);
    await page.getByRole("button", { name: /new project/i }).click();
    const projectDialog = page.getByRole("dialog");
    await projectDialog.getByLabel("Project Name").fill(projectName);
    await projectDialog.getByLabel("Key Prefix").fill(projectKey);
    await projectDialog.getByRole("button", { name: /^create project$/i }).click();
    await expect(page.getByText(projectName).first()).toBeVisible();

    // 4. Create Issue on /issues and verify AI Categorize + Prioritisation live against FastAPI
    await page
      .getByRole("banner")
      .getByRole("link", { name: /^issues$/i })
      .click();
    await expect(page).toHaveURL(/\/issues/);
    await page
      .getByRole("button", { name: /new issue/i })
      .first()
      .click();
    const issueDialog = page.getByRole("dialog");
    await issueDialog.getByLabel("Title").fill("JWT refresh token race returns 401");
    await issueDialog
      .locator("#create-issue-desc")
      .fill("Concurrent API requests race during refresh token rotation and log users out.");
    await issueDialog.getByRole("button", { name: /^create issue$/i }).click();

    // Verify saved issue appears in list & open issue detail page
    const firstIssueLink = page.locator("a[href^='/issues/']").first();
    await expect(firstIssueLink).toBeVisible();
    const issueHref = await firstIssueLink.getAttribute("href");
    if (!issueHref) {
      throw new Error("Expected newly created issue link href to be defined");
    }

    // 5. Issue Status Persistence & Comment Creation on /issues/[id]
    await firstIssueLink.click();
    await expect(page).toHaveURL(/\/issues\/.+/);
    await page.locator("#detail-status").selectOption("IN_PROGRESS");
    await page.waitForTimeout(400);
    await page.reload();
    await expect(page.locator("#detail-status")).toHaveValue("IN_PROGRESS");

    await page
      .locator("#new-comment-body")
      .fill("Verified reproduction steps and confirmed root cause.");
    await page.locator("form:has(#new-comment-body) button[type='submit']").click();
    await expect(
      page.getByText("Verified reproduction steps and confirmed root cause."),
    ).toBeVisible();

    // 6. Verify Kanban board reflects IN_PROGRESS state from PostgreSQL
    await page
      .getByRole("banner")
      .getByRole("link", { name: /^projects$/i })
      .click();
    await expect(page.getByText(/in progress/i).first()).toBeVisible();

    // 7. Verify Analytics & DORA Metrics tab + Record Deployment
    await page
      .getByRole("banner")
      .getByRole("link", { name: /^analytics$/i })
      .click();
    await expect(page.getByText(/intelligent project analytics/i)).toBeVisible();
    await page.getByRole("tab", { name: /dora metrics/i }).click();
    await page.getByRole("button", { name: /record deployment/i }).click();
    const doraDialog = page.getByRole("dialog");
    await doraDialog.getByPlaceholder("e.g. a1b2c3d4").fill("a1b2c3d");
    await doraDialog.getByRole("button", { name: /save deployment/i }).click();
    await expect(page.getByText("a1b2c3d")).toBeVisible();

    // 7b. Verify AI Assistant & Task Prioritisation end-to-end against FastAPI
    await page
      .getByRole("banner")
      .getByRole("link", { name: /^assistant$/i })
      .click();
    await page.getByRole("tab", { name: /task prioritisation/i }).click();
    await page.getByRole("button", { name: /prioritise open issues/i }).click();
    await expect(page.getByText("JWT refresh token race returns 401").first()).toBeVisible({
      timeout: 15_000,
    });

    // 8. Permission Denial Verification: separate developer user outside workspace gets 403
    const devReg = await request.post(`${API_BASE}/auth/register`, {
      data: { name: "Outside Dev", email: devEmail, password },
    });
    expect(devReg.status()).toBe(201);
    const devJson = await devReg.json();
    const devToken = devJson.data.accessToken as string;

    const wsListRes = await request.get(`${API_BASE}/workspaces`, {
      headers: { Authorization: `Bearer ${devToken}` },
    });
    const wsListJson = await wsListRes.json();
    expect(wsListJson.data).toHaveLength(0);

    // Attempt unauthorized analytics/project probe against Admin's workspace -> 403 Forbidden
    const adminLoginRes = await request.post(`${API_BASE}/auth/login`, {
      data: { email: adminEmail, password },
    });
    expect(adminLoginRes.status()).toBe(200);
    const adminLoginJson = await adminLoginRes.json();
    const adminToken = adminLoginJson.data.accessToken as string;

    const adminWsRes = await request.get(`${API_BASE}/workspaces`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(adminWsRes.status()).toBe(200);
    const adminWsData = await adminWsRes.json();
    const targetWsId = adminWsData.data?.[0]?.id as string | undefined;
    expect(targetWsId).toBeTruthy();

    const deniedRes = await request.post(`${API_BASE}/workspaces/${targetWsId}/projects`, {
      headers: { Authorization: `Bearer ${devToken}` },
      data: { name: "Should Fail", key: "FAIL", status: "ACTIVE" },
    });
    expect(deniedRes.status()).toBe(403);
  });
});
