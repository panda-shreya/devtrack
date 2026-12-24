import { API_ERROR_CODES } from "@devtrack/shared";
import type { NextFunction, Request, Response } from "express";
import { MulterError } from "multer";
import { ZodError } from "zod";
import { env } from "../config/env.js";
import { logger } from "../config/logger.js";
import { AppError, NotFoundError } from "../utils/errors.js";
import { getRequestId } from "../utils/request-context.js";

/**
 * Catches unmatched routes and delegates to the centralized error handler.
 */
export function notFoundHandler(req: Request, _res: Response, next: NextFunction): void {
  next(new NotFoundError(`Route ${req.method} ${req.originalUrl} not found`));
}

/**
 * Centralized Express error handler ensuring consistent error envelopes and
 * preventing stack trace or secret exposure in production responses.
 */
export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction): void {
  const requestId = getRequestId(req);

  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      error: {
        code: err.code,
        message: err.message,
        details: err.details,
      },
      meta: { requestId },
    });
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      success: false,
      error: {
        code: API_ERROR_CODES.VALIDATION_ERROR,
        message: "Request validation failed",
        details: err.issues.map((issue) => ({
          field: issue.path.join(".") || "root",
          message: issue.message,
        })),
      },
      meta: { requestId },
    });
    return;
  }

  if (err instanceof MulterError) {
    const isTooLarge = err.code === "LIMIT_FILE_SIZE";
    res.status(isTooLarge ? 413 : 400).json({
      success: false,
      error: {
        code: API_ERROR_CODES.VALIDATION_ERROR,
        message: isTooLarge ? "Attachment exceeds the 10 MB maximum file size" : err.message,
        details: [
          {
            field: err.field || "file",
            message: err.message,
          },
        ],
      },
      meta: { requestId },
    });
    return;
  }

  if (
    err instanceof SyntaxError &&
    "status" in err &&
    (err as { status?: number }).status === 400
  ) {
    res.status(400).json({
      success: false,
      error: {
        code: API_ERROR_CODES.VALIDATION_ERROR,
        message: "Malformed JSON request body",
        details: [],
      },
      meta: { requestId },
    });
    return;
  }

  const errorMessage = err instanceof Error ? err.message : "Unknown error";
  const errorStack = err instanceof Error ? err.stack : undefined;

  logger.error("Unhandled API exception", {
    requestId,
    method: req.method,
    path: req.originalUrl,
    error: errorMessage,
    ...(env.NODE_ENV !== "production" && errorStack ? { stack: errorStack } : {}),
  });

  res.status(500).json({
    success: false,
    error: {
      code: API_ERROR_CODES.INTERNAL_SERVER_ERROR,
      message: "An unexpected internal error occurred",
      details: [],
    },
    meta: { requestId },
  });
}
