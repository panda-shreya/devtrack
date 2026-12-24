import type { PrismaClient } from "@prisma/client";
import { getPrismaClient } from "../../config/prisma.js";
import { ConflictError } from "../../utils/errors.js";
import { isPrismaUniqueError } from "../../utils/prisma-helpers.js";

export interface PublicUserRecord {
  id: string;
  email: string;
  name: string;
  avatarUrl: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface AuthUserWithSecret extends PublicUserRecord {
  passwordHash: string;
}

export interface RefreshTokenRecord {
  id: string;
  userId: string;
  tokenHash: string;
  familyId: string;
  expiresAt: Date;
  revokedAt: Date | null;
  userAgent: string | null;
  ipAddress: string | null;
  createdAt: Date;
}

export interface CreateUserInput {
  name: string;
  email: string;
  passwordHash: string;
}

export interface CreateRefreshTokenInput {
  userId: string;
  tokenHash: string;
  familyId: string;
  expiresAt: Date;
  userAgent?: string | undefined;
  ipAddress?: string | undefined;
}

export interface AuthRepository {
  findUserByEmail(email: string): Promise<AuthUserWithSecret | null>;
  findPublicUserById(userId: string): Promise<PublicUserRecord | null>;
  createUser(input: CreateUserInput): Promise<PublicUserRecord>;
  createRefreshToken(input: CreateRefreshTokenInput): Promise<RefreshTokenRecord>;
  findRefreshTokenByHash(tokenHash: string): Promise<RefreshTokenRecord | null>;
  rotateRefreshToken(
    previousTokenId: string,
    replacement: CreateRefreshTokenInput,
  ): Promise<RefreshTokenRecord>;
  revokeRefreshTokenFamily(familyId: string): Promise<void>;
  revokeAllUserRefreshTokens(userId: string): Promise<void>;
}

const publicUserSelect = {
  id: true,
  email: true,
  name: true,
  avatarUrl: true,
  createdAt: true,
  updatedAt: true,
} as const;

export class PrismaAuthRepository implements AuthRepository {
  constructor(private readonly resolvePrisma: () => PrismaClient = getPrismaClient) {}

  private get prisma(): PrismaClient {
    return this.resolvePrisma();
  }

  async findUserByEmail(email: string): Promise<AuthUserWithSecret | null> {
    return this.prisma.user.findUnique({
      where: { email },
      select: {
        ...publicUserSelect,
        passwordHash: true,
      },
    });
  }

  async findPublicUserById(userId: string): Promise<PublicUserRecord | null> {
    return this.prisma.user.findUnique({
      where: { id: userId },
      select: publicUserSelect,
    });
  }

  async createUser(input: CreateUserInput): Promise<PublicUserRecord> {
    try {
      return await this.prisma.user.create({
        data: {
          name: input.name,
          email: input.email,
          passwordHash: input.passwordHash,
        },
        select: publicUserSelect,
      });
    } catch (error) {
      if (isPrismaUniqueError(error)) {
        throw new ConflictError("An account with this email already exists");
      }
      throw error;
    }
  }

  async createRefreshToken(input: CreateRefreshTokenInput): Promise<RefreshTokenRecord> {
    return this.prisma.refreshToken.create({
      data: {
        userId: input.userId,
        tokenHash: input.tokenHash,
        familyId: input.familyId,
        expiresAt: input.expiresAt,
        ...(input.userAgent !== undefined ? { userAgent: input.userAgent } : {}),
        ...(input.ipAddress !== undefined ? { ipAddress: input.ipAddress } : {}),
      },
    });
  }

  async findRefreshTokenByHash(tokenHash: string): Promise<RefreshTokenRecord | null> {
    return this.prisma.refreshToken.findUnique({
      where: { tokenHash },
    });
  }

  async rotateRefreshToken(
    previousTokenId: string,
    replacement: CreateRefreshTokenInput,
  ): Promise<RefreshTokenRecord> {
    return this.prisma.$transaction(async (tx) => {
      await tx.refreshToken.update({
        where: { id: previousTokenId },
        data: { revokedAt: new Date() },
      });

      return tx.refreshToken.create({
        data: {
          userId: replacement.userId,
          tokenHash: replacement.tokenHash,
          familyId: replacement.familyId,
          expiresAt: replacement.expiresAt,
          ...(replacement.userAgent !== undefined ? { userAgent: replacement.userAgent } : {}),
          ...(replacement.ipAddress !== undefined ? { ipAddress: replacement.ipAddress } : {}),
        },
      });
    });
  }

  async revokeRefreshTokenFamily(familyId: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: {
        familyId,
        revokedAt: null,
      },
      data: {
        revokedAt: new Date(),
      },
    });
  }

  async revokeAllUserRefreshTokens(userId: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: {
        userId,
        revokedAt: null,
      },
      data: {
        revokedAt: new Date(),
      },
    });
  }
}
