import { Router } from "express";
import multer from "multer";
import { requireAuth } from "../../middleware/auth.js";
import {
  authorize,
  PERMISSION_POLICIES,
  requireWorkspaceMember,
  type WorkspaceMembershipResolver,
} from "../../middleware/rbac.js";
import { validateRequest } from "../../middleware/validate.js";
import type { ObjectStorageProvider } from "../../utils/object-storage.js";
import { AttachmentController } from "./controller.js";
import type { AttachmentRepository } from "./repository.js";
import { AttachmentService } from "./service.js";
import {
  attachmentParamsSchema,
  issueRefParamsSchema,
  MAX_ATTACHMENT_SIZE_BYTES,
  signedAttachmentParamsSchema,
  signedAttachmentQuerySchema,
} from "./validator.js";

const uploadSingleFile = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_ATTACHMENT_SIZE_BYTES,
    files: 1,
  },
}).single("file");

export function createAttachmentRouter(
  attachmentRepository: AttachmentRepository,
  storageProvider: ObjectStorageProvider,
  membershipResolver: WorkspaceMembershipResolver,
): Router {
  const router = Router({ mergeParams: true });
  const service = new AttachmentService(attachmentRepository, storageProvider);
  const controller = new AttachmentController(service);

  router.use(
    requireAuth,
    validateRequest({ params: issueRefParamsSchema }),
    requireWorkspaceMember(membershipResolver),
    authorize(PERMISSION_POLICIES.ACCESS_WORKSPACE),
  );

  router.get("/", controller.list);
  router.post("/", uploadSingleFile, controller.upload);
  router.get(
    "/:attachmentId/download-url",
    validateRequest({ params: attachmentParamsSchema }),
    controller.getSignedUrl,
  );
  router.get(
    "/:attachmentId/content",
    validateRequest({ params: attachmentParamsSchema }),
    controller.downloadAuthorized,
  );
  router.delete(
    "/:attachmentId",
    validateRequest({ params: attachmentParamsSchema }),
    controller.remove,
  );

  return router;
}

export function createSignedAttachmentRouter(
  attachmentRepository: AttachmentRepository,
  storageProvider: ObjectStorageProvider,
): Router {
  const router = Router();
  const service = new AttachmentService(attachmentRepository, storageProvider);
  const controller = new AttachmentController(service);

  router.get(
    "/:attachmentId",
    validateRequest({ params: signedAttachmentParamsSchema, query: signedAttachmentQuerySchema }),
    controller.downloadSigned,
  );

  return router;
}
