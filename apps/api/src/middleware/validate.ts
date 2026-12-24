import type { NextFunction, Request, Response } from "express";
import type { ZodError, ZodTypeAny } from "zod";
import { ValidationError, type ErrorDetail } from "../utils/errors.js";

export interface ValidationSchemas {
  body?: ZodTypeAny;
  query?: ZodTypeAny;
  params?: ZodTypeAny;
}

function formatZodIssues(err: ZodError): ErrorDetail[] {
  return err.issues.map((issue) => ({
    field: issue.path.join(".") || "root",
    message: issue.message,
  }));
}

/**
 * Validates Express request body, query, and params against Zod schemas.
 * Parsed body/params are written back with unknown keys stripped by Zod.
 */
export function validateRequest(schemas: ValidationSchemas) {
  return (req: Request, res: Response, next: NextFunction): void => {
    try {
      const details: ErrorDetail[] = [];

      if (schemas.params) {
        const parsed = schemas.params.safeParse(req.params);
        if (!parsed.success) {
          details.push(...formatZodIssues(parsed.error));
        } else {
          Object.assign(req.params, parsed.data);
        }
      }

      if (schemas.query) {
        const parsed = schemas.query.safeParse(req.query);
        if (!parsed.success) {
          details.push(...formatZodIssues(parsed.error));
        } else {
          res.locals.validatedQuery = parsed.data;
        }
      }

      if (schemas.body) {
        const parsed = schemas.body.safeParse(req.body);
        if (!parsed.success) {
          details.push(...formatZodIssues(parsed.error));
        } else {
          req.body = parsed.data;
        }
      }

      if (details.length > 0) {
        next(new ValidationError("Request validation failed", details));
        return;
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}
