import type { NextFunction, Request, Response } from "express";
import { API_ERROR_CODES } from "@devtrack/shared";
import { UnauthorizedError } from "../utils/errors.js";
import { verifyAccessToken } from "../modules/auth/token-utils.js";

export interface AuthenticatedActor {
  id: string;
  email: string;
  name: string;
}

/**
 * Verifies the Bearer JWT access token on protected routes and attaches the
 * verified actor identity to `res.locals.actorId` and `res.locals.authUser`.
 */
export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  try {
    const authHeader = req.header("authorization");
    if (!authHeader) {
      throw new UnauthorizedError("Missing Authorization header", API_ERROR_CODES.UNAUTHORIZED);
    }

    const [scheme, token] = authHeader.split(" ");
    if (scheme?.toLowerCase() !== "bearer" || !token) {
      throw new UnauthorizedError(
        "Authorization header must use Bearer token format",
        API_ERROR_CODES.UNAUTHORIZED,
      );
    }

    const payload = verifyAccessToken(token);
    res.locals.actorId = payload.sub;
    res.locals.authUser = {
      id: payload.sub,
      email: payload.email,
      name: payload.name,
    } satisfies AuthenticatedActor;

    next();
  } catch (error) {
    next(error);
  }
}
