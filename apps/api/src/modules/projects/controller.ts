import type { NextFunction, Request, Response } from "express";
import { getActorId, getValidatedQuery } from "../../middleware/actor-context.js";
import { sendCreated, sendPaginated, sendSuccess } from "../../utils/api-response.js";
import type { ProjectService } from "./service.js";
import type {
  AddProjectMemberBody,
  CreateProjectBody,
  ListProjectsQuery,
  ProjectMemberParams,
  ProjectParams,
  UpdateProjectBody,
  UpdateProjectMemberBody,
  WorkspaceParams,
} from "./validator.js";

export class ProjectController {
  constructor(private readonly projectService: ProjectService) {}

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { workspaceId } = req.params as WorkspaceParams;
      const actorId = getActorId(res);
      const query = getValidatedQuery<ListProjectsQuery>(res);
      const result = await this.projectService.listProjects(workspaceId, actorId, query);
      if (result.cacheStatus) {
        res.setHeader("X-Cache", result.cacheStatus);
      }
      sendPaginated(req, res, result.projects, result.pagination);
    } catch (error) {
      next(error);
    }
  };

  getById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { workspaceId, projectId } = req.params as ProjectParams;
      const actorId = getActorId(res);
      const result = await this.projectService.getProjectByIdWithCacheStatus(
        workspaceId,
        projectId,
        actorId,
      );
      res.setHeader("X-Cache", result.cacheStatus);
      sendSuccess(req, res, result.project);
    } catch (error) {
      next(error);
    }
  };

  getOverview = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { workspaceId, projectId } = req.params as ProjectParams;
      const actorId = getActorId(res);
      const result = await this.projectService.getProjectOverviewWithCacheStatus(
        workspaceId,
        projectId,
        actorId,
      );
      res.setHeader("X-Cache", result.cacheStatus);
      sendSuccess(req, res, result.overview);
    } catch (error) {
      next(error);
    }
  };

  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { workspaceId } = req.params as WorkspaceParams;
      const actorId = getActorId(res);
      const body = req.body as CreateProjectBody;
      const project = await this.projectService.createProject(workspaceId, actorId, body);
      sendCreated(req, res, project);
    } catch (error) {
      next(error);
    }
  };

  update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { workspaceId, projectId } = req.params as ProjectParams;
      const actorId = getActorId(res);
      const body = req.body as UpdateProjectBody;
      const project = await this.projectService.updateProject(
        workspaceId,
        projectId,
        actorId,
        body,
      );
      sendSuccess(req, res, project);
    } catch (error) {
      next(error);
    }
  };

  archive = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { workspaceId, projectId } = req.params as ProjectParams;
      const actorId = getActorId(res);
      const project = await this.projectService.archiveProject(workspaceId, projectId, actorId);
      sendSuccess(req, res, project);
    } catch (error) {
      next(error);
    }
  };

  restore = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { workspaceId, projectId } = req.params as ProjectParams;
      const actorId = getActorId(res);
      const project = await this.projectService.restoreProject(workspaceId, projectId, actorId);
      sendSuccess(req, res, project);
    } catch (error) {
      next(error);
    }
  };

  listMembers = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { workspaceId, projectId } = req.params as ProjectParams;
      const actorId = getActorId(res);
      const members = await this.projectService.listProjectMembers(workspaceId, projectId, actorId);
      sendSuccess(req, res, members);
    } catch (error) {
      next(error);
    }
  };

  addMember = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { workspaceId, projectId } = req.params as ProjectParams;
      const actorId = getActorId(res);
      const body = req.body as AddProjectMemberBody;
      const member = await this.projectService.addProjectMember(
        workspaceId,
        projectId,
        actorId,
        body,
      );
      sendCreated(req, res, member);
    } catch (error) {
      next(error);
    }
  };

  updateMemberRole = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { workspaceId, projectId, projectMemberId } = req.params as ProjectMemberParams;
      const actorId = getActorId(res);
      const body = req.body as UpdateProjectMemberBody;
      const member = await this.projectService.updateProjectMemberRole(
        workspaceId,
        projectId,
        projectMemberId,
        actorId,
        body,
      );
      sendSuccess(req, res, member);
    } catch (error) {
      next(error);
    }
  };

  removeMember = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { workspaceId, projectId, projectMemberId } = req.params as ProjectMemberParams;
      const actorId = getActorId(res);
      await this.projectService.removeProjectMember(
        workspaceId,
        projectId,
        projectMemberId,
        actorId,
      );
      sendSuccess(req, res, { removed: true, projectMemberId });
    } catch (error) {
      next(error);
    }
  };
}
