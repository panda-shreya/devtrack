import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  ISSUE_PRIORITIES,
  ISSUE_SEVERITIES,
  ISSUE_STATUSES,
  ISSUE_TYPES,
  WORKSPACE_ROLES,
} from "@devtrack/shared";
import { describe, expect, it } from "@jest/globals";
import {
  DeploymentStatus,
  IssuePriority,
  IssueSeverity,
  IssueStatus,
  IssueType,
  WorkspaceRole,
} from "@prisma/client";

const API_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SCHEMA_PATH = path.join(API_ROOT, "prisma", "schema.prisma");
const MIGRATION_PATH = path.join(
  API_ROOT,
  "prisma",
  "migrations",
  "20261209000000_init_schema",
  "migration.sql",
);

const REQUIRED_MODELS = [
  "User",
  "RefreshToken",
  "Workspace",
  "WorkspaceMember",
  "Invitation",
  "Project",
  "ProjectMember",
  "Issue",
  "IssueLabel",
  "IssueLabelOnIssue",
  "Comment",
  "Attachment",
  "Activity",
  "Notification",
  "DeploymentEvent",
  "IssueEmbedding",
] as const;

describe("Prisma schema & SQL migration contracts", () => {
  const schemaText = readFileSync(SCHEMA_PATH, "utf8");
  const migrationSql = readFileSync(MIGRATION_PATH, "utf8");

  it("declares all 15 required core models plus IssueLabelOnIssue", () => {
    for (const modelName of REQUIRED_MODELS) {
      expect(schemaText).toMatch(new RegExp(`model\\s+${modelName}\\s+\\{`));
    }
  });

  it("enforces composite tenant-isolation unique constraints and foreign keys", () => {
    expect(schemaText).toContain("@@unique([id, workspaceId])");
    expect(schemaText).toContain("references: [id, workspaceId]");
  });

  it("initial migration enables pgvector extension and HNSW cosine similarity index", () => {
    expect(migrationSql).toContain("CREATE EXTENSION IF NOT EXISTS vector;");
    expect(migrationSql).toContain("issue_embeddings_embedding_hnsw_idx");
    expect(migrationSql).toContain("vector_cosine_ops");
  });

  it("keeps generated Prisma enums in exact parity with @devtrack/shared", () => {
    expect(Object.values(WorkspaceRole)).toEqual([...WORKSPACE_ROLES]);
    expect(Object.values(IssueStatus)).toEqual([...ISSUE_STATUSES]);
    expect(Object.values(IssuePriority)).toEqual([...ISSUE_PRIORITIES]);
    expect(Object.values(IssueSeverity)).toEqual([...ISSUE_SEVERITIES]);
    expect(Object.values(IssueType)).toEqual([...ISSUE_TYPES]);
    expect(Object.values(DeploymentStatus)).toEqual(["SUCCESS", "FAILED", "ROLLED_BACK"]);
  });
});
