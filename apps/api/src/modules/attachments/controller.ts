import type { NextFunction, Request, Response } from "express";
import { getActorId, getValidatedQuery } from "../../middleware/actor-context.js";
import { getWorkspaceRole } from "../../middleware/rbac.js";
import { sendCreated, sendSuccess } from "../../utils/api-response.js";
import type { AttachmentService } from "./service.js";
import type {
  AttachmentParams,
  IssueRefParams,
  SignedAttachmentParams,
  SignedAttachmentQuery,
} from "./validator.js";

function streamAttachmentResponse(
  res: Response,
  fileName: string,
  mimeType: string,
  buffer: Buffer,
): void {
  const safeHeaderName = fileName.replace(/["\\\r\n]/g, "_");
  res.setHeader("Content-Type", mimeType);
  res.setHeader("Content-Length", String(buffer.length));
  res.setHeader("Content-Disposition", `attachment; filename="${safeHeaderName}"`);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "private, max-age=60");
  res.status(200).send(buffer);
}

export class AttachmentController {
  constructor(private readonly attachmentService: AttachmentService) {}

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { workspaceId, issueId } = req.params as IssueRefParams;
      const items = await this.attachmentService.listAttachments(workspaceId, issueId);
      sendSuccess(req, res, items);
    } catch (error) {
      next(error);
    }
  };

  upload = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { workspaceId, issueId } = req.params as IssueRefParams;
      const actorId = getActorId(res);
      const created = await this.attachmentService.uploadAttachment(
        workspaceId,
        issueId,
        actorId,
        req.file,
      );
      sendCreated(req, res, created);
    } catch (error) {
      next(error);
    }
  };

  getSignedUrl = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { workspaceId, issueId, attachmentId } = req.params as AttachmentParams;
      const result = await this.attachmentService.getSignedDownloadUrl(
        workspaceId,
        issueId,
        attachmentId,
      );
      sendSuccess(req, res, result);
    } catch (error) {
      next(error);
    }
  };

  downloadAuthorized = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { workspaceId, issueId, attachmentId } = req.params as AttachmentParams;
      const { attachment, buffer } = await this.attachmentService.getAuthorizedContent(
        workspaceId,
        issueId,
        attachmentId,
      );
      streamAttachmentResponse(res, attachment.fileName, attachment.mimeType, buffer);
    } catch (error) {
      next(error);
    }
  };

  downloadSigned = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { attachmentId } = req.params as SignedAttachmentParams;
      const { expires, sig } = getValidatedQuery<SignedAttachmentQuery>(res);
      const { attachment, buffer } = await this.attachmentService.getSignedDownloadContent(
        attachmentId,
        expires,
        sig,
      );
      streamAttachmentResponse(res, attachment.fileName, attachment.mimeType, buffer);
    } catch (error) {
      next(error);
    }
  };

  remove = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { workspaceId, issueId, attachmentId } = req.params as AttachmentParams;
      const actorId = getActorId(res);
      const actorRole = getWorkspaceRole(res);
      await this.attachmentService.deleteAttachment(
        workspaceId,
        issueId,
        attachmentId,
        actorId,
        actorRole,
      );
      sendSuccess(req, res, { id: attachmentId, deleted: true });
    } catch (error) {
      next(error);
    }
  };
}
