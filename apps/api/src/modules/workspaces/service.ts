import { createHash, randomBytes } from "node:crypto";
import { API_ERROR_CODES } from "@devtrack/shared";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "../../utils/errors.js";
import type {
  AcceptInvitationResult,
  InvitationPublicRecord,
  WorkspaceMemberDetailRecord,
  WorkspaceRepository,
  WorkspaceSummaryRecord,
} from "./repository.js";
import type {
  CreateInvitationBody,
  CreateWorkspaceBody,
  UpdateMemberRoleBody,
  UpdateWorkspaceBody,
} from "./validator.js";

const INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function slugifyWorkspaceName(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 42);
  return base.length >= 2 ? base : "workspace";
}

function hashInviteToken(rawToken: string): string {
  return createHash("sha256").update(rawToken).digest("hex");
}

export interface CreatedInvitationResponse {
  invitation: InvitationPublicRecord;
  inviteToken: string;
}

export class WorkspaceService {
  constructor(private readonly workspaceRepository: WorkspaceRepository) {}

  async listWorkspaces(actorId: string): Promise<WorkspaceSummaryRecord[]> {
    return this.workspaceRepository.listForUser(actorId);
  }

  async getWorkspaceById(workspaceId: string, actorId: string): Promise<WorkspaceSummaryRecord> {
    const workspace = await this.workspaceRepository.findForMember(workspaceId, actorId);
    if (!workspace) {
      throw new NotFoundError("Workspace was not found");
    }
    return workspace;
  }

  async createWorkspace(
    actorId: string,
    body: CreateWorkspaceBody,
  ): Promise<WorkspaceSummaryRecord> {
    const requestedSlug = body.slug ?? slugifyWorkspaceName(body.name);

    let candidateSlug = requestedSlug;
    if (body.slug) {
      const taken = await this.workspaceRepository.existsBySlug(candidateSlug);
      if (taken) {
        throw new ConflictError(`Workspace slug '${candidateSlug}' is already taken`);
      }
    } else if (await this.workspaceRepository.existsBySlug(candidateSlug)) {
      const suffix = Math.random().toString(36).slice(2, 6);
      candidateSlug = `${requestedSlug}-${suffix}`;
    }

    return this.workspaceRepository.createWithAdmin({
      actorId,
      name: body.name,
      slug: candidateSlug,
    });
  }

  async updateWorkspace(
    workspaceId: string,
    actorId: string,
    body: UpdateWorkspaceBody,
  ): Promise<WorkspaceSummaryRecord> {
    if (body.slug) {
      const taken = await this.workspaceRepository.existsBySlug(body.slug, workspaceId);
      if (taken) {
        throw new ConflictError(`Workspace slug '${body.slug}' is already taken`);
      }
    }

    return this.workspaceRepository.updateWorkspace(workspaceId, actorId, {
      name: body.name,
      slug: body.slug,
    });
  }

  async listMembers(workspaceId: string): Promise<WorkspaceMemberDetailRecord[]> {
    return this.workspaceRepository.listMembers(workspaceId);
  }

  async updateMemberRole(
    workspaceId: string,
    memberId: string,
    actorId: string,
    body: UpdateMemberRoleBody,
  ): Promise<WorkspaceMemberDetailRecord> {
    const target = await this.workspaceRepository.findMemberById(workspaceId, memberId);
    if (!target) {
      throw new NotFoundError("Workspace member was not found");
    }

    if (target.role === body.role) {
      return target;
    }

    if (target.role === "ADMIN" && body.role !== "ADMIN") {
      const adminCount = await this.workspaceRepository.countAdmins(workspaceId);
      if (adminCount <= 1) {
        throw new ValidationError("Cannot demote the last workspace administrator", [
          { field: "role", message: "Workspace must retain at least one ADMIN" },
        ]);
      }
    }

    return this.workspaceRepository.updateMemberRole(workspaceId, memberId, body.role, actorId);
  }

  async removeMember(workspaceId: string, memberId: string, actorId: string): Promise<void> {
    const target = await this.workspaceRepository.findMemberById(workspaceId, memberId);
    if (!target) {
      throw new NotFoundError("Workspace member was not found");
    }

    if (target.role === "ADMIN") {
      const adminCount = await this.workspaceRepository.countAdmins(workspaceId);
      if (adminCount <= 1) {
        throw new ValidationError("Cannot remove the last workspace administrator", [
          { field: "memberId", message: "Workspace must retain at least one ADMIN" },
        ]);
      }
    }

    await this.workspaceRepository.removeMember(workspaceId, memberId, actorId);
  }

  async listInvitations(workspaceId: string): Promise<InvitationPublicRecord[]> {
    return this.workspaceRepository.listInvitations(workspaceId);
  }

  async createInvitation(
    workspaceId: string,
    actorId: string,
    body: CreateInvitationBody,
  ): Promise<CreatedInvitationResponse> {
    const alreadyMember = await this.workspaceRepository.isEmailMember(workspaceId, body.email);
    if (alreadyMember) {
      throw new ConflictError("This user is already a member of the workspace");
    }

    const alreadyInvited = await this.workspaceRepository.hasPendingInvitation(
      workspaceId,
      body.email,
    );
    if (alreadyInvited) {
      throw new ConflictError("An active invitation already exists for this email");
    }

    const rawToken = randomBytes(32).toString("base64url");
    const tokenHash = hashInviteToken(rawToken);
    const expiresAt = new Date(Date.now() + INVITATION_TTL_MS);

    const invitation = await this.workspaceRepository.createInvitation({
      workspaceId,
      email: body.email,
      role: body.role,
      tokenHash,
      invitedById: actorId,
      expiresAt,
    });

    return { invitation, inviteToken: rawToken };
  }

  async revokeInvitation(
    workspaceId: string,
    invitationId: string,
    actorId: string,
  ): Promise<InvitationPublicRecord> {
    return this.workspaceRepository.revokeInvitation(workspaceId, invitationId, actorId);
  }

  async acceptInvitation(actorId: string, rawToken: string): Promise<AcceptInvitationResult> {
    const tokenHash = hashInviteToken(rawToken);
    const invitation = await this.workspaceRepository.findInvitationByTokenHash(tokenHash);
    if (!invitation) {
      throw new NotFoundError("Invitation token is invalid");
    }

    if (invitation.status !== "PENDING") {
      throw new ValidationError(`Invitation cannot be accepted (status: ${invitation.status})`, [
        { field: "token", message: "Invitation is no longer active" },
      ]);
    }

    if (invitation.expiresAt.getTime() <= Date.now()) {
      throw new ValidationError("Invitation has expired", [
        { field: "token", message: "Request a new invitation from a workspace admin" },
      ]);
    }

    const userEmail = await this.workspaceRepository.findUserEmailById(actorId);
    if (!userEmail || userEmail.toLowerCase() !== invitation.email.toLowerCase()) {
      throw new ForbiddenError(
        "This invitation was issued for a different email address",
        API_ERROR_CODES.FORBIDDEN_INSUFFICIENT_ROLE,
      );
    }

    const alreadyMember = await this.workspaceRepository.isEmailMember(
      invitation.workspaceId,
      userEmail.toLowerCase(),
    );
    if (alreadyMember) {
      throw new ConflictError("You are already a member of this workspace");
    }

    return this.workspaceRepository.acceptInvitation(
      invitation.id,
      invitation.workspaceId,
      actorId,
      invitation.role,
    );
  }
}
