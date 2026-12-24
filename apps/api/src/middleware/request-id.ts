import { randomUUID } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { setRequestId } from "../utils/request-context.js";

const HEADER_NAME = "x-request-id";
const SAFE_ID_PATTERN = /^[a-zA-Z0-9_-]{8,64}$/;

/**
 * Ensures every incoming request carries a correlation ID for logs and error envelopes.
 */
export function requestIdMiddleware(req: Request, res: Response, next: NextFunction): void {
  const incoming = req.header(HEADER_NAME);
  const requestId = incoming && SAFE_ID_PATTERN.test(incoming) ? incoming : `req_${randomUUID()}`;

  setRequestId(req, requestId);
  res.setHeader("X-Request-Id", requestId);
  next();
}
