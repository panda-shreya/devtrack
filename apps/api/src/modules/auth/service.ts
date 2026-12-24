import { randomUUID } from "node:crypto";
import { API_ERROR_CODES } from "@devtrack/shared";
import bcrypt from "bcryptjs";
import { env } from "../../config/env.js";
import { logger } from "../../config/logger.js";
import { ConflictError, UnauthorizedError } from "../../utils/errors.js";
import type { AuthRepository, PublicUserRecord } from "./repository.js";
import {
  generateOpaqueRefreshToken,
  hashRefreshToken,
  issueAccessToken,
  parseDurationToMs,
} from "./token-utils.js";
import type { LoginBody, RegisterBody } from "./validator.js";

const DEFAULT_REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const BCRYPT_ROUNDS = env.NODE_ENV === "test" ? 4 : 12;
// Precomputed valid bcrypt hash used to equalize timing when login email is not found.
const DUMMY_PASSWORD_HASH = "$2b$04$CwTycUXWue0Thq9StjUM0uJ8zU9x7A4p2Y6gR6N7q5J8f6nX9z1kW";

export interface SessionClientContext {
  userAgent?: string | undefined;
  ipAddress?: string | undefined;
}

export interface AuthSessionResult {
  user: PublicUserRecord;
  accessToken: string;
  refreshToken: string;
  refreshMaxAgeMs: number;
}

export class AuthService {
  private readonly refreshTtlMs: number;

  constructor(private readonly authRepository: AuthRepository) {
    this.refreshTtlMs = parseDurationToMs(env.JWT_REFRESH_TTL, DEFAULT_REFRESH_TTL_MS);
  }

  private async createSessionForUser(
    user: PublicUserRecord,
    context: SessionClientContext,
  ): Promise<AuthSessionResult> {
    const rawRefreshToken = generateOpaqueRefreshToken();
    const tokenHash = hashRefreshToken(rawRefreshToken);
    const familyId = randomUUID();
    const expiresAt = new Date(Date.now() + this.refreshTtlMs);

    await this.authRepository.createRefreshToken({
      userId: user.id,
      tokenHash,
      familyId,
      expiresAt,
      userAgent: context.userAgent,
      ipAddress: context.ipAddress,
    });

    const accessToken = issueAccessToken({
      userId: user.id,
      email: user.email,
      name: user.name,
    });

    return {
      user,
      accessToken,
      refreshToken: rawRefreshToken,
      refreshMaxAgeMs: this.refreshTtlMs,
    };
  }

  async register(body: RegisterBody, context: SessionClientContext): Promise<AuthSessionResult> {
    const existing = await this.authRepository.findUserByEmail(body.email);
    if (existing) {
      throw new ConflictError("An account with this email already exists");
    }

    const passwordHash = await bcrypt.hash(body.password, BCRYPT_ROUNDS);
    const user = await this.authRepository.createUser({
      name: body.name,
      email: body.email,
      passwordHash,
    });

    return this.createSessionForUser(user, context);
  }

  async login(body: LoginBody, context: SessionClientContext): Promise<AuthSessionResult> {
    const userWithSecret = await this.authRepository.findUserByEmail(body.email);
    if (!userWithSecret) {
      await bcrypt.compare(body.password, DUMMY_PASSWORD_HASH);
      throw new UnauthorizedError("Invalid email or password", API_ERROR_CODES.UNAUTHORIZED);
    }

    const passwordMatches = await bcrypt.compare(body.password, userWithSecret.passwordHash);
    if (!passwordMatches) {
      throw new UnauthorizedError("Invalid email or password", API_ERROR_CODES.UNAUTHORIZED);
    }

    const publicUser: PublicUserRecord = {
      id: userWithSecret.id,
      email: userWithSecret.email,
      name: userWithSecret.name,
      avatarUrl: userWithSecret.avatarUrl,
      createdAt: userWithSecret.createdAt,
      updatedAt: userWithSecret.updatedAt,
    };

    return this.createSessionForUser(publicUser, context);
  }

  async refreshSession(
    rawRefreshToken: string | undefined,
    context: SessionClientContext,
  ): Promise<AuthSessionResult> {
    if (!rawRefreshToken) {
      throw new UnauthorizedError("Refresh token is missing", API_ERROR_CODES.UNAUTHORIZED);
    }

    const tokenHash = hashRefreshToken(rawRefreshToken);
    const existingToken = await this.authRepository.findRefreshTokenByHash(tokenHash);
    if (!existingToken) {
      throw new UnauthorizedError("Invalid refresh session", API_ERROR_CODES.UNAUTHORIZED);
    }

    // Revoked token presentation signals potential token theft -> invalidate entire family.
    if (existingToken.revokedAt !== null) {
      await this.authRepository.revokeRefreshTokenFamily(existingToken.familyId);
      logger.warn("Refresh token reuse detected; invalidated token family", {
        userId: existingToken.userId,
        familyId: existingToken.familyId,
      });
      throw new UnauthorizedError(
        "Session invalidated due to token reuse",
        API_ERROR_CODES.TOKEN_EXPIRED,
      );
    }

    if (existingToken.expiresAt.getTime() <= Date.now()) {
      await this.authRepository.revokeRefreshTokenFamily(existingToken.familyId);
      throw new UnauthorizedError("Refresh token has expired", API_ERROR_CODES.TOKEN_EXPIRED);
    }

    const user = await this.authRepository.findPublicUserById(existingToken.userId);
    if (!user) {
      throw new UnauthorizedError("User account no longer exists", API_ERROR_CODES.UNAUTHORIZED);
    }

    const replacementRaw = generateOpaqueRefreshToken();
    const replacementHash = hashRefreshToken(replacementRaw);
    const expiresAt = new Date(Date.now() + this.refreshTtlMs);

    await this.authRepository.rotateRefreshToken(existingToken.id, {
      userId: user.id,
      tokenHash: replacementHash,
      familyId: existingToken.familyId,
      expiresAt,
      userAgent: context.userAgent,
      ipAddress: context.ipAddress,
    });

    const accessToken = issueAccessToken({
      userId: user.id,
      email: user.email,
      name: user.name,
    });

    return {
      user,
      accessToken,
      refreshToken: replacementRaw,
      refreshMaxAgeMs: this.refreshTtlMs,
    };
  }

  async logout(rawRefreshToken: string | undefined): Promise<void> {
    if (!rawRefreshToken) {
      return;
    }

    const tokenHash = hashRefreshToken(rawRefreshToken);
    const existingToken = await this.authRepository.findRefreshTokenByHash(tokenHash);
    if (existingToken) {
      await this.authRepository.revokeRefreshTokenFamily(existingToken.familyId);
    }
  }

  async logoutAll(userId: string): Promise<void> {
    await this.authRepository.revokeAllUserRefreshTokens(userId);
  }

  async getCurrentUser(userId: string): Promise<PublicUserRecord> {
    const user = await this.authRepository.findPublicUserById(userId);
    if (!user) {
      throw new UnauthorizedError("User session is invalid", API_ERROR_CODES.UNAUTHORIZED);
    }
    return user;
  }
}
