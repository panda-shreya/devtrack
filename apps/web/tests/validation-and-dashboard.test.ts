import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  commentBodySchema,
  createIssueApiSchema,
  createProjectFormSchema,
  createWorkspaceFormSchema,
  loginFormSchema,
  registerFormSchema,
} from "../src/lib/schemas.js";
import { buildDashboardSnapshotFromApi } from "../src/features/dashboard/build-dashboard-snapshot.js";
import type { IssueDto, ProjectDto } from "../src/lib/types.js";

describe("Day 37 — Frontend Form Validation Schemas", () => {
  it("validates strong registration passwords and clean workspace/project inputs", () => {
    const weakPassword = registerFormSchema.safeParse({
      name: "Alice Dev",
      email: "alice@devtrack.io",
      password: "weak",
    });
    assert.equal(weakPassword.success, false);

    const strongReg = registerFormSchema.safeParse({
      name: "Alice Dev",
      email: "alice@devtrack.io",
      password: "Password123!",
    });
    assert.equal(strongReg.success, true);

    assert.equal(loginFormSchema.safeParse({ email: "bad-email", password: "x" }).success, false);
    assert.equal(
      createWorkspaceFormSchema.safeParse({ name: "Engineering Ops", slug: "eng-ops" }).success,
      true,
    );
    assert.equal(
      createProjectFormSchema.safeParse({
        name: "Core Platform",
        key: "core",
        status: "ACTIVE",
      }).success,
      true,
    );
    assert.equal(
      createProjectFormSchema.safeParse({
        name: "Bad Key",
        key: "1INVALID",
        status: "ACTIVE",
      }).success,
      false,
    );
    assert.equal(
      createIssueApiSchema.safeParse({
        projectId: "11111111-1111-4111-8111-111111111111",
        title: "Fix Kanban flicker",
        description: "",
        type: "BUG",
        status: "TODO",
        priority: "HIGH",
        severity: "HIGH",
      }).success,
      true,
    );
    assert.equal(commentBodySchema.safeParse({ body: "   " }).success, false);
  });
});

describe("Day 37 — Dashboard Snapshot Aggregation Guardrails", () => {
  it("handles empty projects cleanly without NaN division and computes overdue totals accurately", () => {
    const projects: ProjectDto[] = [
      {
        id: "proj-1",
        workspaceId: "ws-1",
        name: "Zero Issue Project",
        key: "ZERO",
        description: null,
        status: "ACTIVE",
        deadline: null,
        issueSequence: 0,
        leadId: null,
        leadName: null,
        archivedAt: null,
        createdAt: "2026-12-01T00:00:00.000Z",
        updatedAt: "2026-12-01T00:00:00.000Z",
        issueCount: 0,
        memberCount: 1,
      },
    ];

    const issues: IssueDto[] = [
      {
        id: "iss-1",
        workspaceId: "ws-1",
        projectId: "proj-1",
        projectKey: "ZERO",
        number: 1,
        key: "ZERO-1",
        title: "Overdue item",
        description: "",
        type: "BUG",
        status: "IN_PROGRESS",
        priority: "URGENT",
        severity: "CRITICAL",
        aiCategory: null,
        position: 1000,
        reporterId: "u-1",
        reporterName: "Alice",
        assigneeId: null,
        assigneeName: null,
        labels: [],
        dueDate: "2025-01-01T00:00:00.000Z",
        archivedAt: null,
        createdAt: "2026-12-01T00:00:00.000Z",
        updatedAt: "2026-12-02T00:00:00.000Z",
      },
    ];

    const snapshot = buildDashboardSnapshotFromApi("30d", projects, issues);
    assert.equal(snapshot.kpis.overdueIssues, 1);
    assert.equal(snapshot.kpis.openIssues, 1);
    assert.equal(Number.isNaN(snapshot.healthScore), false);
    assert.equal(snapshot.projects[0]?.health, "AT_RISK");
  });
});
