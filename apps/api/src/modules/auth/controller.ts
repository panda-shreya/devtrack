import type { CookieOptions, NextFunction, Request, Response } from "express";
import { env } from "../../config/env.js";
import { getActorId } from "../../middleware/actor-context.js";
import { sendCreated, sendSuccess } from "../../utils/api-response.js";
import type { AuthService, SessionClientContext } from "./service.js";
import { REFRESH_COOKIE_NAME } from "./token-utils.js";
import type { LoginBody, RegisterBody } from "./validator.js";

function getCookieBaseOptions(): CookieOptions {
  return {
    httpOnly: true,
    secure: env.resolvedCookieSecure,
    sameSite: env.resolvedCookieSameSite,
    path: "/api/v1/auth",
    ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
  };
}

function setRefreshCookie(res: Response, refreshToken: string, maxAgeMs: number): void {
  res.cookie(REFRESH_COOKIE_NAME, refreshToken, {
    ...getCookieBaseOptions(),
    maxAge: maxAgeMs,
  });
}

function clearRefreshCookie(res: Response): void {
  res.clearCookie(REFRESH_COOKIE_NAME, getCookieBaseOptions());
}

function extractClientContext(req: Request): SessionClientContext {
  const userAgent = req.header("user-agent");
  const ipAddress = req.ip;
  return {
    ...(userAgent ? { userAgent } : {}),
    ...(ipAddress ? { ipAddress } : {}),
  };
}

function readRefreshCookie(req: Request): string | undefined {
  const cookies = req.cookies as Record<string, unknown> | undefined;
  const raw = cookies?.[REFRESH_COOKIE_NAME];
  return typeof raw === "string" && raw.length > 0 ? raw : undefined;
}

export class AuthController {
  constructor(private readonly authService: AuthService) {}

  register = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const body = req.body as RegisterBody;
      const session = await this.authService.register(body, extractClientContext(req));
      setRefreshCookie(res, session.refreshToken, session.refreshMaxAgeMs);
      sendCreated(req, res, {
        user: session.user,
        accessToken: session.accessToken,
      });
    } catch (error) {
      next(error);
    }
  };

  login = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const body = req.body as LoginBody;
      const session = await this.authService.login(body, extractClientContext(req));
      setRefreshCookie(res, session.refreshToken, session.refreshMaxAgeMs);
      sendSuccess(req, res, {
        user: session.user,
        accessToken: session.accessToken,
      });
    } catch (error) {
      next(error);
    }
  };

  refresh = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const rawCookie = readRefreshCookie(req);
      const session = await this.authService.refreshSession(rawCookie, extractClientContext(req));
      setRefreshCookie(res, session.refreshToken, session.refreshMaxAgeMs);
      sendSuccess(req, res, {
        user: session.user,
        accessToken: session.accessToken,
      });
    } catch (error) {
      clearRefreshCookie(res);
      next(error);
    }
  };

  logout = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const rawCookie = readRefreshCookie(req);
      await this.authService.logout(rawCookie);
      clearRefreshCookie(res);
      sendSuccess(req, res, { loggedOut: true });
    } catch (error) {
      clearRefreshCookie(res);
      next(error);
    }
  };

  logoutAll = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const actorId = getActorId(res);
      await this.authService.logoutAll(actorId);
      clearRefreshCookie(res);
      sendSuccess(req, res, { revokedAll: true });
    } catch (error) {
      next(error);
    }
  };

  me = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const actorId = getActorId(res);
      const user = await this.authService.getCurrentUser(actorId);
      sendSuccess(req, res, { user });
    } catch (error) {
      next(error);
    }
  };
}
