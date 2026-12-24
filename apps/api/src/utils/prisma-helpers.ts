import type { PrismaClient } from "@prisma/client";
import { Prisma } from "@prisma/client";
import { API_ERROR_CODES, type WorkspaceRole } from "@devtrack/shared";
import { ForbiddenError, NotFoundError } from "./errors.js";
import type { PaginationMeta } from "./api-response.js";

export function isPrismaUniqueError(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

export function isPrismaNotFoundError(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025";
}

export function buildPaginationMeta(page: number, limit: number, total: number): PaginationMeta {
  return {
    page,
    limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
}

/**
 * Ensures the target workspace exists and the acting user is a member of it,
 * returning the verified backend WorkspaceRole.
 */
export async function assertPrismaWorkspaceMembership(
  prisma: PrismaClient,
  workspaceId: string,
  userId: string,
): Promise<WorkspaceRole> {
  const workspace = await prisma.workspace.findUnique({
    where: { id: workspaceId },
    select: { id: true },
  });

  if (!workspace) {
    throw new NotFoundError("Workspace was not found");
  }

  const membership = await prisma.workspaceMember.findUnique({
    where: {
      workspaceId_userId: {
        workspaceId,
        userId,
      },
    },
    select: { role: true },
  });

  if (!membership) {
    throw new ForbiddenError(
      "You are not a member of this workspace",
      API_ERROR_CODES.FORBIDDEN_NOT_WORKSPACE_MEMBER,
    );
  }

  return membership.role;
}

export async function isPrismaWorkspaceMember(
  prisma: PrismaClient,
  workspaceId: string,
  userId: string,
): Promise<boolean> {
  const membership = await prisma.workspaceMember.findUnique({
    where: {
      workspaceId_userId: {
        workspaceId,
        userId,
      },
    },
    select: { id: true },
  });

  return membership !== null;
}
