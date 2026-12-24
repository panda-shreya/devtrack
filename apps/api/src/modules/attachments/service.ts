import { randomUUID } from "node:crypto";
import { API_ERROR_CODES, type WorkspaceRole } from "@devtrack/shared";
import { env } from "../../config/env.js";
import { hasRolePermission, PERMISSION_POLICIES } from "../../middleware/rbac.js";
import { ForbiddenError, NotFoundError, ValidationError } from "../../utils/errors.js";
import {
  verifySignedAttachmentToken,
  type ObjectStorageProvider,
} from "../../utils/object-storage.js";
import type { AttachmentIssueScope, AttachmentRecord, AttachmentRepository } from "./repository.js";
import { validateUploadedFile } from "./validator.js";

export interface PublicAttachmentDto {
  id: string;
  workspaceId: string;
  issueId: string;
  uploadedById: string;
  uploadedByName: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: Date;
}

export interface SignedDownloadUrlDto {
  downloadUrl: string;
  fileName: string;
  mimeType: string;
  expiresInSeconds: number;
  expiresAt: string;
}

function toPublicAttachmentDto(record: AttachmentRecord): PublicAttachmentDto {
  return {
    id: record.id,
    workspaceId: record.workspaceId,
    issueId: record.issueId,
    uploadedById: record.uploadedById,
    uploadedByName: record.uploadedByName,
    fileName: record.fileName,
    mimeType: record.mimeType,
    sizeBytes: record.sizeBytes,
    createdAt: record.createdAt,
  };
}

export class AttachmentService {
  constructor(
    private readonly attachmentRepository: AttachmentRepository,
    private readonly storageProvider: ObjectStorageProvider,
  ) {}

  private async resolveIssueOrThrow(
    workspaceId: string,
    issueRef: string,
  ): Promise<AttachmentIssueScope> {
    const issue = await this.attachmentRepository.resolveIssueScope(workspaceId, issueRef);
    if (!issue) {
      throw new NotFoundError("Issue was not found in this workspace");
    }
    return issue;
  }

  async listAttachments(workspaceId: string, issueRef: string): Promise<PublicAttachmentDto[]> {
    const issue = await this.resolveIssueOrThrow(workspaceId, issueRef);
    const items = await this.attachmentRepository.listByIssue(workspaceId, issue.id);
    return items.map(toPublicAttachmentDto);
  }

  async uploadAttachment(
    workspaceId: string,
    issueRef: string,
    actorId: string,
    file: Express.Multer.File | undefined,
  ): Promise<PublicAttachmentDto> {
    const issue = await this.resolveIssueOrThrow(workspaceId, issueRef);
    if (issue.archivedAt !== null) {
      throw new ValidationError("Cannot upload attachments to an archived issue", [
        { field: "issueId", message: "Restore the archived issue before uploading files" },
      ]);
    }

    const validated = validateUploadedFile(file);
    const storageKey = `workspaces/${workspaceId}/issues/${issue.id}/${randomUUID()}-${validated.fileName}`;

    await this.storageProvider.putObject({
      key: storageKey,
      body: validated.buffer,
      contentType: validated.mimeType,
    });

    try {
      const created = await this.attachmentRepository.create({
        workspaceId,
        issue,
        actorId,
        fileName: validated.fileName,
        mimeType: validated.mimeType,
        sizeBytes: validated.sizeBytes,
        storageKey,
      });
      return toPublicAttachmentDto(created);
    } catch (error) {
      // Prevent orphaned object storage blobs if PostgreSQL persistence fails
      await this.storageProvider.deleteObject(storageKey).catch(() => undefined);
      throw error;
    }
  }

  async getSignedDownloadUrl(
    workspaceId: string,
    issueRef: string,
    attachmentId: string,
  ): Promise<SignedDownloadUrlDto> {
    const issue = await this.resolveIssueOrThrow(workspaceId, issueRef);
    const attachment = await this.attachmentRepository.findById(
      workspaceId,
      issue.id,
      attachmentId,
    );
    if (!attachment) {
      throw new NotFoundError("Attachment was not found on this issue");
    }

    const expiresInSeconds = env.ATTACHMENT_SIGNED_URL_TTL_SECONDS;
    const downloadUrl = await this.storageProvider.getSignedDownloadUrl({
      attachmentId: attachment.id,
      key: attachment.storageKey,
      fileName: attachment.fileName,
      mimeType: attachment.mimeType,
      expiresInSeconds,
    });

    return {
      downloadUrl,
      fileName: attachment.fileName,
      mimeType: attachment.mimeType,
      expiresInSeconds,
      expiresAt: new Date(Date.now() + expiresInSeconds * 1000).toISOString(),
    };
  }

  async getAuthorizedContent(
    workspaceId: string,
    issueRef: string,
    attachmentId: string,
  ): Promise<{ attachment: PublicAttachmentDto; buffer: Buffer }> {
    const issue = await this.resolveIssueOrThrow(workspaceId, issueRef);
    const attachment = await this.attachmentRepository.findById(
      workspaceId,
      issue.id,
      attachmentId,
    );
    if (!attachment) {
      throw new NotFoundError("Attachment was not found on this issue");
    }

    const buffer = await this.storageProvider.getObjectBuffer(attachment.storageKey);
    return { attachment: toPublicAttachmentDto(attachment), buffer };
  }

  async getSignedDownloadContent(
    attachmentId: string,
    expires: number,
    signature: string,
  ): Promise<{ attachment: PublicAttachmentDto; buffer: Buffer }> {
    const attachment = await this.attachmentRepository.findByIdForSignedDownload(attachmentId);
    if (!attachment) {
      throw new NotFoundError("Attachment was not found");
    }

    const verification = verifySignedAttachmentToken({
      attachmentId: attachment.id,
      storageKey: attachment.storageKey,
      expires,
      signature,
    });

    if (verification.expired) {
      throw new ForbiddenError(
        "Signed download URL has expired. Request a new download link.",
        API_ERROR_CODES.TOKEN_EXPIRED,
      );
    }

    if (!verification.valid) {
      throw new ForbiddenError(
        "Invalid attachment download signature",
        API_ERROR_CODES.FORBIDDEN_INSUFFICIENT_ROLE,
      );
    }

    const buffer = await this.storageProvider.getObjectBuffer(attachment.storageKey);
    return { attachment: toPublicAttachmentDto(attachment), buffer };
  }

  async deleteAttachment(
    workspaceId: string,
    issueRef: string,
    attachmentId: string,
    actorId: string,
    actorRole: WorkspaceRole,
  ): Promise<void> {
    const issue = await this.resolveIssueOrThrow(workspaceId, issueRef);
    const attachment = await this.attachmentRepository.findById(
      workspaceId,
      issue.id,
      attachmentId,
    );
    if (!attachment) {
      throw new NotFoundError("Attachment was not found on this issue");
    }

    const canManageAny = hasRolePermission(actorRole, PERMISSION_POLICIES.MANAGE_ATTACHMENTS);
    if (attachment.uploadedById !== actorId && !canManageAny) {
      throw new ForbiddenError(
        "Only the uploader or a workspace admin/manager can delete this attachment",
        API_ERROR_CODES.FORBIDDEN_INSUFFICIENT_ROLE,
      );
    }

    await this.attachmentRepository.delete({
      workspaceId,
      issue,
      attachmentId: attachment.id,
      fileName: attachment.fileName,
      actorId,
    });

    await this.storageProvider.deleteObject(attachment.storageKey).catch(() => undefined);
  }
}
