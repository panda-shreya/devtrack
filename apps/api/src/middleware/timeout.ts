import type { NextFunction, Request, Response } from "express";
import { logger } from "../config/logger.js";
import { getRequestId } from "../utils/request-context.js";

/**
 * Guards against hung requests by enforcing an upper response time bound.
 */
export function requestTimeoutMiddleware(timeoutMs: number) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const timer = setTimeout(() => {
      if (res.headersSent) return;
      const requestId = getRequestId(req);
      logger.warn("HTTP request timed out", {
        requestId,
        method: req.method,
        path: req.originalUrl,
        timeoutMs,
      });
      res.status(503).json({
        success: false,
        error: {
          code: "REQUEST_TIMEOUT",
          message: "Request exceeded server processing timeout",
          details: [],
        },
        meta: { requestId },
      });
    }, timeoutMs);

    res.on("finish", () => clearTimeout(timer));
    res.on("close", () => clearTimeout(timer));
    next();
  };
}
