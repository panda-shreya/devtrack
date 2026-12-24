import type { NextFunction, Request, Response } from "express";
import { getActorId } from "../../middleware/actor-context.js";
import { sendCreated, sendSuccess } from "../../utils/api-response.js";
import type { WorkspaceService } from "./service.js";
import type {
  AcceptInvitationBody,
  CreateInvitationBody,
  CreateWorkspaceBody,
  InvitationParams,
  MemberParams,
  UpdateMemberRoleBody,
  UpdateWorkspaceBody,
  WorkspaceParams,
} from "./validator.js";

export class WorkspaceController {
  constructor(private readonly workspaceService: WorkspaceService) {}

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const actorId = getActorId(res);
      const workspaces = await this.workspaceService.listWorkspaces(actorId);
      sendSuccess(req, res, workspaces);
    } catch (error) {
      next(error);
    }
  };

  getById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { workspaceId } = req.params as WorkspaceParams;
      const actorId = getActorId(res);
      const workspace = await this.workspaceService.getWorkspaceById(workspaceId, actorId);
      sendSuccess(req, res, workspace);
    } catch (error) {
      next(error);
    }
  };

  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const actorId = getActorId(res);
      const body = req.body as CreateWorkspaceBody;
      const workspace = await this.workspaceService.createWorkspace(actorId, body);
      sendCreated(req, res, workspace);
    } catch (error) {
      next(error);
    }
  };

  update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { workspaceId } = req.params as WorkspaceParams;
      const actorId = getActorId(res);
      const body = req.body as UpdateWorkspaceBody;
      const workspace = await this.workspaceService.updateWorkspace(workspaceId, actorId, body);
      sendSuccess(req, res, workspace);
    } catch (error) {
      next(error);
    }
  };

  listMembers = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { workspaceId } = req.params as WorkspaceParams;
      const members = await this.workspaceService.listMembers(workspaceId);
      sendSuccess(req, res, members);
    } catch (error) {
      next(error);
    }
  };

  updateMemberRole = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { workspaceId, memberId } = req.params as MemberParams;
      const actorId = getActorId(res);
      const body = req.body as UpdateMemberRoleBody;
      const updated = await this.workspaceService.updateMemberRole(
        workspaceId,
        memberId,
        actorId,
        body,
      );
      sendSuccess(req, res, updated);
    } catch (error) {
      next(error);
    }
  };

  removeMember = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { workspaceId, memberId } = req.params as MemberParams;
      const actorId = getActorId(res);
      await this.workspaceService.removeMember(workspaceId, memberId, actorId);
      sendSuccess(req, res, { removed: true, memberId });
    } catch (error) {
      next(error);
    }
  };

  listInvitations = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { workspaceId } = req.params as WorkspaceParams;
      const invitations = await this.workspaceService.listInvitations(workspaceId);
      sendSuccess(req, res, invitations);
    } catch (error) {
      next(error);
    }
  };

  createInvitation = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { workspaceId } = req.params as WorkspaceParams;
      const actorId = getActorId(res);
      const body = req.body as CreateInvitationBody;
      const created = await this.workspaceService.createInvitation(workspaceId, actorId, body);
      sendCreated(req, res, created);
    } catch (error) {
      next(error);
    }
  };

  revokeInvitation = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { workspaceId, invitationId } = req.params as InvitationParams;
      const actorId = getActorId(res);
      const invitation = await this.workspaceService.revokeInvitation(
        workspaceId,
        invitationId,
        actorId,
      );
      sendSuccess(req, res, invitation);
    } catch (error) {
      next(error);
    }
  };

  acceptInvitation = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const actorId = getActorId(res);
      const { token } = req.body as AcceptInvitationBody;
      const result = await this.workspaceService.acceptInvitation(actorId, token);
      sendSuccess(req, res, result);
    } catch (error) {
      next(error);
    }
  };
}
