import { createHash, randomBytes, randomUUID } from "node:crypto";
import { API_ERROR_CODES } from "@devtrack/shared";
import jwt, { type SignOptions } from "jsonwebtoken";
import { env } from "../../config/env.js";
import { UnauthorizedError } from "../../utils/errors.js";

export const REFRESH_COOKIE_NAME = "devtrack_refresh_token";

export interface AccessTokenPayload {
  sub: string;
  email: string;
  name: string;
  jti: string;
  iat?: number;
  exp?: number;
}

export interface IssueAccessTokenInput {
  userId: string;
  email: string;
  name: string;
  expiresIn?: SignOptions["expiresIn"];
}

/**
 * Parses compact duration strings such as "15m", "7d", "1h", or "30s" into milliseconds.
 */
export function parseDurationToMs(duration: string, fallbackMs: number): number {
  const match = /^(\d+)([smhd])$/i.exec(duration.trim());
  if (!match) {
    return fallbackMs;
  }

  const amount = Number(match[1]);
  const unit = match[2]?.toLowerCase();

  switch (unit) {
    case "s":
      return amount * 1000;
    case "m":
      return amount * 60 * 1000;
    case "h":
      return amount * 60 * 60 * 1000;
    case "d":
      return amount * 24 * 60 * 60 * 1000;
    default:
      return fallbackMs;
  }
}

export function issueAccessToken(input: IssueAccessTokenInput): string {
  const expiresIn = (input.expiresIn ?? env.JWT_ACCESS_TTL) as NonNullable<
    SignOptions["expiresIn"]
  >;
  return jwt.sign(
    {
      email: input.email,
      name: input.name,
    },
    env.jwtAccessSecret,
    {
      subject: input.userId,
      jwtid: randomUUID(),
      expiresIn,
      issuer: "devtrack-api",
    },
  );
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  try {
    const decoded = jwt.verify(token, env.jwtAccessSecret, {
      issuer: "devtrack-api",
    });

    if (typeof decoded === "string" || typeof decoded.sub !== "string") {
      throw new UnauthorizedError("Invalid access token payload", API_ERROR_CODES.UNAUTHORIZED);
    }

    const email = typeof decoded.email === "string" ? decoded.email : "";
    const name = typeof decoded.name === "string" ? decoded.name : "";
    const jti = typeof decoded.jti === "string" ? decoded.jti : "";

    return {
      sub: decoded.sub,
      email,
      name,
      jti,
      ...(typeof decoded.iat === "number" ? { iat: decoded.iat } : {}),
      ...(typeof decoded.exp === "number" ? { exp: decoded.exp } : {}),
    };
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      throw error;
    }
    if (error instanceof jwt.TokenExpiredError) {
      throw new UnauthorizedError("Access token has expired", API_ERROR_CODES.TOKEN_EXPIRED);
    }
    throw new UnauthorizedError("Invalid access token", API_ERROR_CODES.UNAUTHORIZED);
  }
}

export function generateOpaqueRefreshToken(): string {
  return randomBytes(48).toString("base64url");
}

export function hashRefreshToken(rawToken: string): string {
  return createHash("sha256").update(rawToken).digest("hex");
}
