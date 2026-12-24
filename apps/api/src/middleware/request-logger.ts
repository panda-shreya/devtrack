import type { NextFunction, Request, Response } from "express";
import { logger } from "../config/logger.js";
import { getRequestId } from "../utils/request-context.js";

/**
 * Logs structured HTTP completion telemetry without recording sensitive headers or bodies.
 */
export function requestLoggerMiddleware(req: Request, res: Response, next: NextFunction): void {
  const startedAt = process.hrtime.bigint();

  res.on("finish", () => {
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
    const statusCode = res.statusCode;

    const meta = {
      requestId: getRequestId(req),
      method: req.method,
      path: req.originalUrl,
      statusCode,
      durationMs: Number(durationMs.toFixed(2)),
    };

    if (statusCode >= 500) {
      logger.error("HTTP request failed", meta);
    } else if (statusCode >= 400) {
      logger.warn("HTTP client error", meta);
    } else {
      logger.info("HTTP request completed", meta);
    }
  });

  next();
}
