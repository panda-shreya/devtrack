import type { Prisma, PrismaClient } from "@prisma/client";
import { getPrismaClient } from "../../config/prisma.js";
import { NotFoundError } from "../../utils/errors.js";
import { isPrismaNotFoundError } from "../../utils/prisma-helpers.js";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface AttachmentRecord {
  id: string;
  workspaceId: string;
  issueId: string;
  uploadedById: string;
  uploadedByName: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  storageKey: string;
  createdAt: Date;
}

export interface AttachmentIssueScope {
  id: string;
  projectId: string;
  key: string;
  archivedAt: Date | null;
}

export interface CreateAttachmentInput {
  workspaceId: string;
  issue: AttachmentIssueScope;
  actorId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  storageKey: string;
}

export interface DeleteAttachmentInput {
  workspaceId: string;
  issue: AttachmentIssueScope;
  attachmentId: string;
  fileName: string;
  actorId: string;
}

export interface AttachmentRepository {
  resolveIssueScope(workspaceId: string, issueRef: string): Promise<AttachmentIssueScope | null>;
  listByIssue(workspaceId: string, issueId: string): Promise<AttachmentRecord[]>;
  findById(
    workspaceId: string,
    issueId: string,
    attachmentId: string,
  ): Promise<AttachmentRecord | null>;
  findByIdForSignedDownload(attachmentId: string): Promise<AttachmentRecord | null>;
  create(input: CreateAttachmentInput): Promise<AttachmentRecord>;
  delete(input: DeleteAttachmentInput): Promise<void>;
}

const attachmentSelect = {
  id: true,
  workspaceId: true,
  issueId: true,
  uploadedById: true,
  uploadedBy: {
    select: { name: true },
  },
  fileName: true,
  mimeType: true,
  sizeBytes: true,
  storageKey: true,
  createdAt: true,
} satisfies Prisma.AttachmentSelect;

type SelectedAttachmentRow = Prisma.AttachmentGetPayload<{ select: typeof attachmentSelect }>;

function mapAttachmentRow(row: SelectedAttachmentRow): AttachmentRecord {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    issueId: row.issueId,
    uploadedById: row.uploadedById,
    uploadedByName: row.uploadedBy.name,
    fileName: row.fileName,
    mimeType: row.mimeType,
    sizeBytes: row.sizeBytes,
    storageKey: row.storageKey,
    createdAt: row.createdAt,
  };
}

export class PrismaAttachmentRepository implements AttachmentRepository {
  constructor(private readonly resolvePrisma: () => PrismaClient = getPrismaClient) {}

  private get prisma(): PrismaClient {
    return this.resolvePrisma();
  }

  async resolveIssueScope(
    workspaceId: string,
    issueRef: string,
  ): Promise<AttachmentIssueScope | null> {
    if (UUID_REGEX.test(issueRef)) {
      return this.prisma.issue.findUnique({
        where: {
          id_workspaceId: {
            id: issueRef,
            workspaceId,
          },
        },
        select: {
          id: true,
          projectId: true,
          key: true,
          archivedAt: true,
        },
      });
    }

    return this.prisma.issue.findUnique({
      where: {
        workspaceId_key: {
          workspaceId,
          key: issueRef.toUpperCase(),
        },
      },
      select: {
        id: true,
        projectId: true,
        key: true,
        archivedAt: true,
      },
    });
  }

  async listByIssue(workspaceId: string, issueId: string): Promise<AttachmentRecord[]> {
    const rows = await this.prisma.attachment.findMany({
      where: { workspaceId, issueId },
      orderBy: { createdAt: "desc" },
      select: attachmentSelect,
    });

    return rows.map(mapAttachmentRow);
  }

  async findById(
    workspaceId: string,
    issueId: string,
    attachmentId: string,
  ): Promise<AttachmentRecord | null> {
    const row = await this.prisma.attachment.findFirst({
      where: {
        id: attachmentId,
        workspaceId,
        issueId,
      },
      select: attachmentSelect,
    });

    return row ? mapAttachmentRow(row) : null;
  }

  async findByIdForSignedDownload(attachmentId: string): Promise<AttachmentRecord | null> {
    const row = await this.prisma.attachment.findUnique({
      where: { id: attachmentId },
      select: attachmentSelect,
    });

    return row ? mapAttachmentRow(row) : null;
  }

  async create(input: CreateAttachmentInput): Promise<AttachmentRecord> {
    return this.prisma.$transaction(async (tx) => {
      const created = await tx.attachment.create({
        data: {
          workspaceId: input.workspaceId,
          issueId: input.issue.id,
          uploadedById: input.actorId,
          fileName: input.fileName,
          mimeType: input.mimeType,
          sizeBytes: input.sizeBytes,
          storageKey: input.storageKey,
        },
        select: attachmentSelect,
      });

      await tx.activity.create({
        data: {
          workspaceId: input.workspaceId,
          projectId: input.issue.projectId,
          issueId: input.issue.id,
          actorId: input.actorId,
          action: "ATTACHMENT_UPLOADED",
          metadata: {
            key: input.issue.key,
            attachmentId: created.id,
            fileName: created.fileName,
            sizeBytes: created.sizeBytes,
          },
        },
      });

      return mapAttachmentRow(created);
    });
  }

  async delete(input: DeleteAttachmentInput): Promise<void> {
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.attachment.delete({
          where: { id: input.attachmentId },
        });

        await tx.activity.create({
          data: {
            workspaceId: input.workspaceId,
            projectId: input.issue.projectId,
            issueId: input.issue.id,
            actorId: input.actorId,
            action: "ATTACHMENT_DELETED",
            metadata: {
              key: input.issue.key,
              attachmentId: input.attachmentId,
              fileName: input.fileName,
            },
          },
        });
      });
    } catch (error) {
      if (isPrismaNotFoundError(error)) {
        throw new NotFoundError("Attachment was not found on this issue");
      }
      throw error;
    }
  }
}
