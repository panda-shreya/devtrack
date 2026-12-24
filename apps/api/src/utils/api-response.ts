import type { Request, Response } from "express";
import { getRequestId } from "./request-context.js";

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export function sendSuccess<T>(req: Request, res: Response, data: T, statusCode = 200): void {
  res.status(statusCode).json({
    success: true,
    data,
    meta: {
      requestId: getRequestId(req),
    },
  });
}

export function sendCreated<T>(req: Request, res: Response, data: T): void {
  sendSuccess(req, res, data, 201);
}

export function sendPaginated<T>(
  req: Request,
  res: Response,
  data: readonly T[],
  pagination: PaginationMeta,
): void {
  res.status(200).json({
    success: true,
    data,
    meta: {
      requestId: getRequestId(req),
      pagination,
    },
  });
}
