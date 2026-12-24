import type { IssuePerson, IssueRecord } from "./types";

/**
 * Isolated Week 1 prototype data for /issues and /issues/[id].
 * Replaced in Week 2 (Day 14) and Week 3 (Day 17) by PostgreSQL-backed
 * Express REST APIs and real Activity audit trails.
 */

const SHREY: IssuePerson = { id: "u-1", name: "Shrey Dev", role: "ADMIN" };
const ANANYA: IssuePerson = { id: "u-2", name: "Ananya Rao", role: "MANAGER" };
const MAYA: IssuePerson = { id: "u-3", name: "Maya Lin", role: "DEVELOPER" };
const RAHUL: IssuePerson = { id: "u-4", name: "Rahul Verma", role: "DEVELOPER" };
const ALEX: IssuePerson = { id: "u-5", name: "Alex Chen", role: "DEVELOPER" };

export const MOCK_TEAM_MEMBERS: readonly IssuePerson[] = [SHREY, ANANYA, MAYA, RAHUL, ALEX];

export const MOCK_PROJECTS_LOOKUP: Record<string, string> = {
  DEV: "Platform Core",
  API: "Auth & RBAC Gateway",
  UI: "Obsidian Design System",
};

export const INITIAL_ISSUES: readonly IssueRecord[] = [
  {
    id: "issue-105",
    key: "DEV-105",
    projectKey: "DEV",
    projectName: "Platform Core",
    title: "Enforce refresh-token family revocation on concurrent replay",
    description:
      "When a rotated refresh token is replayed outside the 5-second grace window, revoke the entire token family in PostgreSQL and terminate active sessions to prevent stolen-cookie reuse.",
    type: "BUG",
    status: "IN_PROGRESS",
    priority: "URGENT",
    severity: "CRITICAL",
    labels: ["security", "auth", "backend"],
    reporter: SHREY,
    assignee: ANANYA,
    dueDate: "2026-12-07",
    isOverdue: true,
    createdAt: "2026-12-02 09:14",
    updatedAt: "2026-12-09 04:40",
    comments: [
      {
        id: "c-105-1",
        author: ANANYA,
        body: "Verified that parallel requests from Next.js hydration can trigger two simultaneous refresh calls. Adding a single-flight mutex on the client and a 5s family grace window on the API.",
        createdAt: "2026-12-08 16:20",
      },
      {
        id: "c-105-2",
        author: SHREY,
        body: "Make sure we hash the refresh token with SHA-256 before persistence and include integration tests for replay detection.",
        createdAt: "2026-12-09 04:15",
      },
    ],
    activities: [
      {
        id: "a-105-1",
        actor: SHREY,
        summary: "created issue DEV-105",
        timestamp: "Dec 02, 09:14",
      },
      {
        id: "a-105-2",
        actor: SHREY,
        summary: "assigned to Ananya Rao and set priority to URGENT",
        timestamp: "Dec 02, 09:18",
      },
      {
        id: "a-105-3",
        actor: ANANYA,
        summary: "moved status from TODO to IN_PROGRESS",
        timestamp: "Dec 05, 11:02",
      },
      {
        id: "a-105-4",
        actor: SHREY,
        summary: "added a comment",
        timestamp: "Dec 09, 04:15",
      },
    ],
  },
  {
    id: "issue-107",
    key: "DEV-107",
    projectKey: "DEV",
    projectName: "Platform Core",
    title: "Authorize Socket.IO workspace room joins via membership lookup",
    description:
      "Validate JWT access token on the Socket.IO handshake and verify WorkspaceMember existence in PostgreSQL before allowing socket.join(workspaceId). Never treat room IDs as authorization.",
    type: "FEATURE",
    status: "IN_REVIEW",
    priority: "HIGH",
    severity: "HIGH",
    labels: ["realtime", "security"],
    reporter: ANANYA,
    assignee: SHREY,
    dueDate: "2026-12-08",
    isOverdue: true,
    createdAt: "2026-12-03 14:10",
    updatedAt: "2026-12-09 03:50",
    comments: [
      {
        id: "c-107-1",
        author: SHREY,
        body: "PR ready with workspace isolation tests confirming cross-tenant sockets receive FORBIDDEN.",
        createdAt: "2026-12-08 21:05",
      },
    ],
    activities: [
      {
        id: "a-107-1",
        actor: ANANYA,
        summary: "created issue DEV-107",
        timestamp: "Dec 03, 14:10",
      },
      {
        id: "a-107-2",
        actor: SHREY,
        summary: "moved status from IN_PROGRESS to IN_REVIEW",
        timestamp: "Dec 08, 21:06",
      },
    ],
  },
  {
    id: "issue-103",
    key: "DEV-103",
    projectKey: "DEV",
    projectName: "Platform Core",
    title: "Implement optimistic rollback for Kanban column drag",
    description:
      "Restore previous column status and surface a clear inline error alert if PATCH /issues/:id/move fails or returns 403.",
    type: "IMPROVEMENT",
    status: "TODO",
    priority: "HIGH",
    severity: "MEDIUM",
    labels: ["frontend", "kanban"],
    reporter: MAYA,
    assignee: MAYA,
    dueDate: "2026-12-12",
    isOverdue: false,
    createdAt: "2026-12-04 10:00",
    updatedAt: "2026-12-08 18:12",
    comments: [],
    activities: [
      {
        id: "a-103-1",
        actor: MAYA,
        summary: "created issue DEV-103",
        timestamp: "Dec 04, 10:00",
      },
    ],
  },
  {
    id: "issue-104",
    key: "API-089",
    projectKey: "API",
    projectName: "Auth & RBAC Gateway",
    title: "Add Zod request validation middleware stripping unknown keys",
    description:
      "Centralize Express params, query, and body parsing with Zod so controllers receive strictly typed inputs and field-level VALIDATION_ERROR responses.",
    type: "TASK",
    status: "TODO",
    priority: "MEDIUM",
    severity: "MEDIUM",
    labels: ["api", "validation"],
    reporter: ANANYA,
    assignee: ALEX,
    dueDate: "2026-12-14",
    isOverdue: false,
    createdAt: "2026-12-05 11:30",
    updatedAt: "2026-12-07 15:40",
    comments: [],
    activities: [
      {
        id: "a-104-1",
        actor: ANANYA,
        summary: "created issue API-089",
        timestamp: "Dec 05, 11:30",
      },
    ],
  },
  {
    id: "issue-106",
    key: "DEV-106",
    projectKey: "DEV",
    projectName: "Platform Core",
    title: "Build FastAPI structured bug triage schema and retry adapter",
    description:
      "Return validated title, domain category, severity, priority, and reproduction steps from an unstructured bug report with human confirmation before save.",
    type: "FEATURE",
    status: "IN_PROGRESS",
    priority: "HIGH",
    severity: "MEDIUM",
    labels: ["ai", "fastapi"],
    reporter: RAHUL,
    assignee: RAHUL,
    dueDate: "2026-12-15",
    isOverdue: false,
    createdAt: "2026-12-05 16:45",
    updatedAt: "2026-12-09 01:10",
    comments: [],
    activities: [
      {
        id: "a-106-1",
        actor: RAHUL,
        summary: "created issue DEV-106",
        timestamp: "Dec 05, 16:45",
      },
    ],
  },
  {
    id: "issue-101",
    key: "DEV-101",
    projectKey: "DEV",
    projectName: "Platform Core",
    title: "Design composite workspace FK constraints on ProjectMember",
    description:
      "Use @@unique([id, workspaceId]) composite keys on Project and WorkspaceMember so cross-workspace assignments are blocked by PostgreSQL constraints.",
    type: "TASK",
    status: "BACKLOG",
    priority: "MEDIUM",
    severity: "HIGH",
    labels: ["database", "multi-tenant"],
    reporter: SHREY,
    assignee: SHREY,
    dueDate: "2026-12-18",
    isOverdue: false,
    createdAt: "2026-12-01 08:30",
    updatedAt: "2026-12-06 12:00",
    comments: [],
    activities: [
      {
        id: "a-101-1",
        actor: SHREY,
        summary: "created issue DEV-101",
        timestamp: "Dec 01, 08:30",
      },
    ],
  },
  {
    id: "issue-108",
    key: "DEV-108",
    projectKey: "DEV",
    projectName: "Platform Core",
    title: "Ship understated monochrome tokens and editorial dashboard layout",
    description:
      "Standardize deep charcoal surfaces, 1px hairlines, tabular numerals, and dark/light parity across all routes.",
    type: "IMPROVEMENT",
    status: "DONE",
    priority: "LOW",
    severity: "LOW",
    labels: ["ui-ux", "design-system"],
    reporter: MAYA,
    assignee: MAYA,
    dueDate: "2026-12-08",
    isOverdue: false,
    createdAt: "2026-12-01 10:15",
    updatedAt: "2026-12-09 05:50",
    comments: [],
    activities: [
      {
        id: "a-108-1",
        actor: MAYA,
        summary: "marked issue DEV-108 as DONE",
        timestamp: "Dec 09, 05:50",
      },
    ],
  },
  {
    id: "issue-102",
    key: "DEV-102",
    projectKey: "DEV",
    projectName: "Platform Core",
    title: "Configure BullMQ retry backoff policy",
    description: "Add exponential backoff and dead-letter logging for AI embedding jobs.",
    type: "TASK",
    status: "BACKLOG",
    priority: "LOW",
    severity: "LOW",
    labels: ["infrastructure", "bullmq"],
    reporter: RAHUL,
    assignee: RAHUL,
    dueDate: "2026-12-21",
    isOverdue: false,
    createdAt: "2026-12-02 12:00",
    updatedAt: "2026-12-06 09:20",
    comments: [],
    activities: [
      {
        id: "a-102-1",
        actor: RAHUL,
        summary: "created issue DEV-102",
        timestamp: "Dec 02, 12:00",
      },
    ],
  },
  {
    id: "issue-104-dev",
    key: "DEV-104",
    projectKey: "DEV",
    projectName: "Platform Core",
    title: "Add Zod request validation middleware",
    description:
      "Strip unknown request fields and emit structured field-level VALIDATION_ERROR details.",
    type: "TASK",
    status: "TODO",
    priority: "MEDIUM",
    severity: "MEDIUM",
    labels: ["api", "validation"],
    reporter: ANANYA,
    assignee: ANANYA,
    dueDate: "2026-12-14",
    isOverdue: false,
    createdAt: "2026-12-03 15:10",
    updatedAt: "2026-12-07 14:25",
    comments: [],
    activities: [
      {
        id: "a-104d-1",
        actor: ANANYA,
        summary: "created issue DEV-104",
        timestamp: "Dec 03, 15:10",
      },
    ],
  },
];
