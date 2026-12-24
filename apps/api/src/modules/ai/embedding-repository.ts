import { randomUUID } from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import type { IssuePriority, IssueStatus, IssueType } from "@devtrack/shared";
import { getPrismaClient } from "../../config/prisma.js";

export interface IndexableIssueRecord {
  id: string;
  workspaceId: string;
  projectId: string;
  key: string;
  title: string;
  description: string;
  status: IssueStatus;
  priority: IssuePriority;
  type: IssueType;
  existingHash: string | null;
  existingModel: string | null;
}

export interface UpsertIssueEmbeddingInput {
  issueId: string;
  workspaceId: string;
  projectId: string;
  contentHash: string;
  model: string;
  embedding: number[];
}

export interface FindSimilarIssuesParams {
  workspaceId: string;
  queryVector: number[];
  threshold: number;
  limit: number;
  projectId?: string | undefined;
  excludeIssueId?: string | undefined;
}

export interface SimilarIssueRow {
  issueId: string;
  projectId: string;
  key: string;
  title: string;
  description: string;
  status: IssueStatus;
  priority: IssuePriority;
  type: IssueType;
  similarityScore: number;
}

export interface IssueEmbeddingRepository {
  listIndexableIssues(
    workspaceId: string,
    projectId?: string,
    limit?: number,
  ): Promise<IndexableIssueRecord[]>;
  findIndexableIssueById(
    workspaceId: string,
    issueId: string,
  ): Promise<IndexableIssueRecord | null>;
  upsertEmbedding(input: UpsertIssueEmbeddingInput): Promise<void>;
  findSimilarIssues(params: FindSimilarIssuesParams): Promise<SimilarIssueRow[]>;
}

/**
 * Formats a finite numeric vector into pgvector's canonical `[v1,v2,...]` literal string.
 */
export function formatPgVectorLiteral(vector: readonly number[]): string {
  const safeValues = vector.map((val) => {
    if (!Number.isFinite(val)) {
      throw new Error("Embedding contains non-finite numeric values");
    }
    return Number(val.toFixed(7));
  });
  return `[${safeValues.join(",")}]`;
}

export class PrismaIssueEmbeddingRepository implements IssueEmbeddingRepository {
  constructor(private readonly resolvePrisma: () => PrismaClient = getPrismaClient) {}

  async listIndexableIssues(
    workspaceId: string,
    projectId?: string,
    limit = 100,
  ): Promise<IndexableIssueRecord[]> {
    const prisma = this.resolvePrisma();
    const rows = await prisma.issue.findMany({
      where: {
        workspaceId,
        archivedAt: null,
        project: { archivedAt: null },
        ...(projectId ? { projectId } : {}),
      },
      orderBy: { updatedAt: "desc" },
      take: limit,
      select: {
        id: true,
        workspaceId: true,
        projectId: true,
        key: true,
        title: true,
        description: true,
        status: true,
        priority: true,
        type: true,
        embedding: {
          select: {
            contentHash: true,
            model: true,
          },
        },
      },
    });

    return rows.map((row) => ({
      id: row.id,
      workspaceId: row.workspaceId,
      projectId: row.projectId,
      key: row.key,
      title: row.title,
      description: row.description,
      status: row.status as IssueStatus,
      priority: row.priority as IssuePriority,
      type: row.type as IssueType,
      existingHash: row.embedding?.contentHash ?? null,
      existingModel: row.embedding?.model ?? null,
    }));
  }

  async findIndexableIssueById(
    workspaceId: string,
    issueId: string,
  ): Promise<IndexableIssueRecord | null> {
    const prisma = this.resolvePrisma();
    const row = await prisma.issue.findFirst({
      where: {
        id: issueId,
        workspaceId,
        archivedAt: null,
      },
      select: {
        id: true,
        workspaceId: true,
        projectId: true,
        key: true,
        title: true,
        description: true,
        status: true,
        priority: true,
        type: true,
        embedding: {
          select: {
            contentHash: true,
            model: true,
          },
        },
      },
    });

    if (!row) return null;

    return {
      id: row.id,
      workspaceId: row.workspaceId,
      projectId: row.projectId,
      key: row.key,
      title: row.title,
      description: row.description,
      status: row.status as IssueStatus,
      priority: row.priority as IssuePriority,
      type: row.type as IssueType,
      existingHash: row.embedding?.contentHash ?? null,
      existingModel: row.embedding?.model ?? null,
    };
  }

  async upsertEmbedding(input: UpsertIssueEmbeddingInput): Promise<void> {
    const prisma = this.resolvePrisma();
    const vectorLiteral = formatPgVectorLiteral(input.embedding);

    await prisma.$executeRawUnsafe(
      `INSERT INTO "issue_embeddings" ("id", "issue_id", "workspace_id", "project_id", "content_hash", "model", "embedding", "updated_at")
       VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5, $6, $7::vector, NOW())
       ON CONFLICT ("issue_id") DO UPDATE
       SET "content_hash" = EXCLUDED."content_hash",
           "model" = EXCLUDED."model",
           "embedding" = EXCLUDED."embedding",
           "updated_at" = NOW()`,
      randomUUID(),
      input.issueId,
      input.workspaceId,
      input.projectId,
      input.contentHash,
      input.model,
      vectorLiteral,
    );
  }

  async findSimilarIssues(params: FindSimilarIssuesParams): Promise<SimilarIssueRow[]> {
    const prisma = this.resolvePrisma();
    const vectorLiteral = formatPgVectorLiteral(params.queryVector);
    const bindings: unknown[] = [vectorLiteral, params.workspaceId, params.threshold];

    const extraFilters: string[] = [];
    if (params.projectId) {
      bindings.push(params.projectId);
      extraFilters.push(`AND i."project_id" = $${bindings.length}::uuid`);
    }
    if (params.excludeIssueId) {
      bindings.push(params.excludeIssueId);
      extraFilters.push(`AND i."id" <> $${bindings.length}::uuid`);
    }

    bindings.push(params.limit);
    const limitParamIndex = bindings.length;

    const sql = `
      SELECT
        i."id" AS "issueId",
        i."project_id" AS "projectId",
        i."key" AS "key",
        i."title" AS "title",
        i."description" AS "description",
        i."status"::text AS "status",
        i."priority"::text AS "priority",
        i."type"::text AS "type",
        (1 - (e."embedding" <=> $1::vector))::float8 AS "similarityScore"
      FROM "issue_embeddings" e
      INNER JOIN "issues" i
        ON i."id" = e."issue_id" AND i."workspace_id" = e."workspace_id"
      WHERE e."workspace_id" = $2::uuid
        AND i."archived_at" IS NULL
        AND e."embedding" IS NOT NULL
        AND (1 - (e."embedding" <=> $1::vector)) >= $3::float8
        ${extraFilters.join("\n        ")}
      ORDER BY e."embedding" <=> $1::vector ASC
      LIMIT $${limitParamIndex}::int
    `;

    return prisma.$queryRawUnsafe<SimilarIssueRow[]>(sql, ...bindings);
  }
}
