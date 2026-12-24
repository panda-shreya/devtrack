import { Router } from "express";
import { requireAuth } from "../../middleware/auth.js";
import { createRateLimiter } from "../../middleware/rate-limit.js";
import { validateRequest } from "../../middleware/validate.js";
import { AuthController } from "./controller.js";
import type { AuthRepository } from "./repository.js";
import { AuthService } from "./service.js";
import { loginBodySchema, registerBodySchema } from "./validator.js";

export interface AuthRouterOptions {
  rateLimitMax: number;
  rateLimitWindowMs: number;
}

export function createAuthRouter(
  authRepository: AuthRepository,
  options: AuthRouterOptions,
): Router {
  const router = Router();
  const service = new AuthService(authRepository);
  const controller = new AuthController(service);

  const authRateLimiter = createRateLimiter({
    windowMs: options.rateLimitWindowMs,
    max: options.rateLimitMax,
    message: "Too many authentication attempts, please try again later.",
  });

  router.post(
    "/register",
    authRateLimiter,
    validateRequest({ body: registerBodySchema }),
    controller.register,
  );

  router.post(
    "/login",
    authRateLimiter,
    validateRequest({ body: loginBodySchema }),
    controller.login,
  );

  router.post("/refresh", authRateLimiter, controller.refresh);
  router.post("/logout", controller.logout);
  router.post("/logout-all", requireAuth, controller.logoutAll);
  router.get("/me", requireAuth, controller.me);

  return router;
}
