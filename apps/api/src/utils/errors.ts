import { API_ERROR_CODES, type ApiErrorCode } from "@devtrack/shared";

export interface ErrorDetail {
  field?: string;
  message: string;
}

/**
 * Base operational error for predictable REST error envelopes.
 */
export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: ApiErrorCode;
  public readonly details: readonly ErrorDetail[];
  public readonly isOperational: boolean;

  constructor(
    message: string,
    statusCode: number,
    code: ApiErrorCode,
    details: readonly ErrorDetail[] = [],
  ) {
    super(message);
    this.name = new.target.name;
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
}

export class ValidationError extends AppError {
  constructor(message = "Request validation failed", details: readonly ErrorDetail[] = []) {
    super(message, 400, API_ERROR_CODES.VALIDATION_ERROR, details);
  }
}

export class UnauthorizedError extends AppError {
  constructor(
    message = "Authentication required",
    code: ApiErrorCode = API_ERROR_CODES.UNAUTHORIZED,
  ) {
    super(message, 401, code);
  }
}

export class ForbiddenError extends AppError {
  constructor(
    message = "You do not have permission to perform this action",
    code: ApiErrorCode = API_ERROR_CODES.FORBIDDEN_INSUFFICIENT_ROLE,
  ) {
    super(message, 403, code);
  }
}

export class NotFoundError extends AppError {
  constructor(message = "Requested resource was not found") {
    super(message, 404, API_ERROR_CODES.RESOURCE_NOT_FOUND);
  }
}

export class ConflictError extends AppError {
  constructor(message = "Resource already exists") {
    super(message, 409, API_ERROR_CODES.CONFLICT_DUPLICATE);
  }
}

export class RateLimitError extends AppError {
  constructor(message = "Too many requests, please try again later") {
    super(message, 429, API_ERROR_CODES.RATE_LIMIT_EXCEEDED);
  }
}

export class InternalError extends AppError {
  constructor(message = "An unexpected internal error occurred") {
    super(message, 500, API_ERROR_CODES.INTERNAL_SERVER_ERROR);
  }
}
