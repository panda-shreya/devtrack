import path from "node:path";
import { z } from "zod";
import { ValidationError } from "../../utils/errors.js";
import { issueRefParamsSchema } from "../issues/validator.js";

export { issueRefParamsSchema, type IssueRefParams } from "../issues/validator.js";

export const MAX_ATTACHMENT_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export const ALLOWED_ATTACHMENT_MIME_TYPES: Record<string, readonly string[]> = {
  "image/png": [".png"],
  "image/jpeg": [".jpg", ".jpeg"],
  "image/webp": [".webp"],
  "image/gif": [".gif"],
  "application/pdf": [".pdf"],
  "text/plain": [".txt", ".log", ".md"],
  "text/markdown": [".md"],
  "application/json": [".json"],
  "text/csv": [".csv"],
  "application/zip": [".zip"],
  "application/x-zip-compressed": [".zip"],
};

export const attachmentParamsSchema = issueRefParamsSchema.extend({
  attachmentId: z.string().uuid(),
});

export const signedAttachmentParamsSchema = z.object({
  attachmentId: z.string().uuid(),
});

export const signedAttachmentQuerySchema = z.object({
  expires: z.coerce.number().int().positive(),
  sig: z.string().regex(/^[a-f0-9]{64}$/i, "Malformed download signature"),
});

export type AttachmentParams = z.infer<typeof attachmentParamsSchema>;
export type SignedAttachmentParams = z.infer<typeof signedAttachmentParamsSchema>;
export type SignedAttachmentQuery = z.infer<typeof signedAttachmentQuerySchema>;

export function sanitizeAttachmentFileName(rawName: string): string {
  const baseName = path.basename(rawName).trim();
  const sanitized = baseName.replace(/[^a-zA-Z0-9._-]/g, "_");
  if (!sanitized || sanitized === "." || sanitized === "..") {
    return "attachment.bin";
  }
  return sanitized.slice(0, 120);
}

export interface ValidatedUploadedFile {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  buffer: Buffer;
}

export function validateUploadedFile(file: Express.Multer.File | undefined): ValidatedUploadedFile {
  if (!file) {
    throw new ValidationError("Attachment file is required", [
      { field: "file", message: "Upload a file using multipart field 'file'" },
    ]);
  }

  if (file.size <= 0 || file.buffer.length === 0) {
    throw new ValidationError("Cannot upload an empty file", [
      { field: "file", message: "File must contain at least 1 byte" },
    ]);
  }

  if (file.size > MAX_ATTACHMENT_SIZE_BYTES) {
    throw new ValidationError("Attachment exceeds the 10 MB maximum file size", [
      { field: "file", message: "Maximum allowed size is 10 MB" },
    ]);
  }

  const normalizedMime = file.mimetype.split(";")[0]?.trim().toLowerCase() ?? "";
  const allowedExts = ALLOWED_ATTACHMENT_MIME_TYPES[normalizedMime];
  const ext = path.extname(file.originalname).toLowerCase();

  if (!allowedExts) {
    throw new ValidationError(`Unsupported file type (${normalizedMime || "unknown"})`, [
      {
        field: "file",
        message: "Allowed types: PNG, JPG, WEBP, GIF, PDF, TXT, LOG, MD, JSON, CSV, ZIP",
      },
    ]);
  }

  if (!allowedExts.includes(ext)) {
    throw new ValidationError(
      `File extension "${ext || "none"}" does not match MIME type "${normalizedMime}"`,
      [{ field: "file", message: `Expected extension: ${allowedExts.join(", ")}` }],
    );
  }

  return {
    fileName: sanitizeAttachmentFileName(file.originalname),
    mimeType: normalizedMime,
    sizeBytes: file.size,
    buffer: file.buffer,
  };
}
