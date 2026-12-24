import type { Response } from "express";
import { UnauthorizedError } from "../utils/errors.js";

/**
 * Reads the verified actor ID populated in `res.locals.actorId` by `requireAuth`.
 */
export function getActorId(res: Response): string {
  const actorId = res.locals.actorId;
  if (typeof actorId !== "string" || actorId.length === 0) {
    throw new UnauthorizedError("Actor identity is missing from request context");
  }
  return actorId;
}

/**
 * Reads Zod-validated query parameters placed in `res.locals.validatedQuery`
 * by `validateRequest` (Express 5 exposes `req.query` as a read-only getter).
 */
export function getValidatedQuery<T>(res: Response): T {
  return res.locals.validatedQuery as T;
}
