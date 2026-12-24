import type { PrismaClient } from "@prisma/client";
import { API_ERROR_CODES, type WorkspaceRole } from "@devtrack/shared";
import type { NextFunction, Request, Response } from "express";
import { getPrismaClient } from "../config/prisma.js";
import { ForbiddenError } from "../utils/errors.js";
import { assertPrismaWorkspaceMembership } from "../utils/prisma-helpers.js";
import { getActorId } from "./actor-context.js";

/**
 * Central RBAC capability-to-role matrix enforced exclusively on the backend.
 */
export const PERMISSION_POLICIES = {
  ACCESS_WORKSPACE: ["ADMIN", "MANAGER", "DEVELOPER"],
  CREATE_PROJECT: ["ADMIN", "MANAGER"],
  UPDATE_PROJECT: ["ADMIN", "MANAGER"],
  DELETE_PROJECT: ["ADMIN", "MANAGER"],
  CREATE_ISSUE: ["ADMIN", "MANAGER", "DEVELOPER"],
  ASSIGN_ISSUE: ["ADMIN", "MANAGER"],
  ARCHIVE_ISSUE: ["ADMIN", "MANAGER"],
  MODERATE_COMMENTS: ["ADMIN", "MANAGER"],
  MANAGE_ATTACHMENTS: ["ADMIN", "MANAGER"],
  RECORD_DEPLOYMENT: ["ADMIN", "MANAGER", "DEVELOPER"],
  INVITE_MEMBER: ["ADMIN"],
  UPDATE_MEMBER_ROLE: ["ADMIN"],
  REMOVE_MEMBER: ["ADMIN"],
  MANAGE_WORKSPACE: ["ADMIN"],
} as const satisfies Record<string, readonly WorkspaceRole[]>;

export interface WorkspaceMembershipResolver {
  verifyMembership(workspaceId: string, userId: string): Promise<WorkspaceRole>;
}

export class PrismaWorkspaceMembershipResolver implements WorkspaceMembershipResolver {
  constructor(private readonly resolvePrisma: () => PrismaClient = getPrismaClient) {}

  async verifyMembership(workspaceId: string, userId: string): Promise<WorkspaceRole> {
    return assertPrismaWorkspaceMembership(this.resolvePrisma(), workspaceId, userId);
  }
}

/**
 * Resolves the authenticated actor's membership and role inside `:workspaceId`
 * directly from the backend store, ignoring any client-supplied role values.
 */
export function requireWorkspaceMember(resolver: WorkspaceMembershipResolver) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const workspaceId = req.params.workspaceId;
      if (typeof workspaceId !== "string" || workspaceId.length === 0) {
        next(
          new ForbiddenError(
            "Workspace scope is missing",
            API_ERROR_CODES.FORBIDDEN_NOT_WORKSPACE_MEMBER,
          ),
        );
        return;
      }

      const actorId = getActorId(res);
      const role = await resolver.verifyMembership(workspaceId, actorId);
      res.locals.workspaceRole = role;
      next();
    } catch (error) {
      next(error);
    }
  };
}

/**
 * Reads the backend-verified workspace role from `res.locals`.
 */
export function getWorkspaceRole(res: Response): WorkspaceRole {
  const role = res.locals.workspaceRole;
  if (role !== "ADMIN" && role !== "MANAGER" && role !== "DEVELOPER") {
    throw new ForbiddenError(
      "Workspace role context is missing",
      API_ERROR_CODES.FORBIDDEN_NOT_WORKSPACE_MEMBER,
    );
  }
  return role;
}

/**
 * Middleware enforcing that the verified workspace member holds one of `allowedRoles`.
 * Example: `authorize(["ADMIN", "MANAGER"])`.
 */
export function authorize(allowedRoles: readonly WorkspaceRole[]) {
  const allowedSet = new Set<WorkspaceRole>(allowedRoles);

  return (_req: Request, res: Response, next: NextFunction): void => {
    try {
      const currentRole = getWorkspaceRole(res);
      if (!allowedSet.has(currentRole)) {
        next(
          new ForbiddenError(
            `Role '${currentRole}' does not have permission to perform this action`,
            API_ERROR_CODES.FORBIDDEN_INSUFFICIENT_ROLE,
          ),
        );
        return;
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}

export function hasRolePermission(
  role: WorkspaceRole,
  allowedRoles: readonly WorkspaceRole[],
): boolean {
  return allowedRoles.includes(role);
}
