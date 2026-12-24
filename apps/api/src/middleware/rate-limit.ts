import { API_ERROR_CODES } from "@devtrack/shared";
import rateLimit, { type RateLimitRequestHandler } from "express-rate-limit";
import { getRequestId } from "../utils/request-context.js";

export interface RateLimiterOptions {
  windowMs: number;
  max: number;
  message?: string;
}

/**
 * Creates a standardized rate-limiting middleware returning DevTrack's error envelope.
 */
export function createRateLimiter(options: RateLimiterOptions): RateLimitRequestHandler {
  return rateLimit({
    windowMs: options.windowMs,
    limit: options.max,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    handler: (req, res) => {
      res.status(429).json({
        success: false,
        error: {
          code: API_ERROR_CODES.RATE_LIMIT_EXCEEDED,
          message: options.message ?? "Too many requests, please try again later.",
          details: [],
        },
        meta: {
          requestId: getRequestId(req),
        },
      });
    },
  });
}
