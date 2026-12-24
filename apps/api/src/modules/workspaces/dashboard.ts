import { Router, type NextFunction, type Request, type Response } from "express";
import type { IssuePriority, IssueStatus } from "@devtrack/shared";
import { requireAuth } from "../../middleware/auth.js";
import {
  authorize,
  PERMISSION_POLICIES,
  requireWorkspaceMember,
  type WorkspaceMembershipResolver,
} from "../../middleware/rbac.js";
import { validateRequest } from "../../middleware/validate.js";
import { sendSuccess } from "../../utils/api-response.js";
import { NoopCacheStore, type CacheStatus, type CacheStore } from "../../utils/cache.js";
import { CACHE_TTL_SECONDS, cacheKeys } from "../../utils/cache-keys.js";
import { workspaceParamsSchema, type WorkspaceParams } from "../../utils/validation-schemas.js";
import type { ActivityRepository, WorkspaceActivityRecord } from "../activities/repository.js";
import type { IssueRecord, IssueRepository } from "../issues/repository.js";
import type { ProjectRepository } from "../projects/repository.js";

export interface DashboardProjectProgressItem {
  id: string;
  key: string;
  name: string;
  status: string;
  deadline: string | null;
  totalIssues: number;
  openIssues: number;
  completedIssues: number;
  overdueIssues: number;
  completionRate: number;
}

export interface DashboardDeadlineItem {
  id: string;
  key: string;
  title: string;
  priority: IssuePriority;
  status: IssueStatus;
  dueDate: string;
  overdue: boolean;
}

export interface WorkspaceDashboardSummary {
  workspaceId: string;
  totalProjects: number;
  activeProjects: number;
  totalIssues: number;
  openIssues: number;
  completedIssues: number;
  overdueIssues: number;
  completionRate: number;
  statusBreakdown: Record<IssueStatus, number>;
  priorityBreakdown: Record<IssuePriority, number>;
  projectSummaries: DashboardProjectProgressItem[];
  upcomingDeadlines: DashboardDeadlineItem[];
  recentActivities: WorkspaceActivityRecord[];
  generatedAt: string;
}

export interface CachedWorkspaceDashboardResult {
  summary: WorkspaceDashboardSummary;
  cacheStatus: CacheStatus;
}

export class WorkspaceDashboardService {
  constructor(
    private readonly projectRepository: ProjectRepository,
    private readonly issueRepository: IssueRepository,
    private readonly activityRepository: ActivityRepository,
    private readonly cache: CacheStore = new NoopCacheStore(),
  ) {}

  async getSummary(workspaceId: string): Promise<CachedWorkspaceDashboardResult> {
    const key = cacheKeys.dashboard(workspaceId);
    const { value, cacheStatus } = await this.cache.getOrSet<WorkspaceDashboardSummary>(
      key,
      CACHE_TTL_SECONDS.DASHBOARD_SUMMARY,
      async () => {
        const [{ items: projects }, { items: issues }, { activities }] = await Promise.all([
          this.projectRepository.list({
            workspaceId,
            page: 1,
            limit: 100,
            includeArchived: false,
            sortBy: "updatedAt",
            sortOrder: "desc",
          }),
          this.issueRepository.list({
            workspaceId,
            page: 1,
            limit: 100,
            includeArchived: false,
            sortBy: "updatedAt",
            sortOrder: "desc",
          }),
          this.activityRepository.listByWorkspace(workspaceId, { page: 1, limit: 8 }),
        ]);

        const nowMs = Date.now();
        const statusBreakdown: Record<IssueStatus, number> = {
          BACKLOG: 0,
          TODO: 0,
          IN_PROGRESS: 0,
          IN_REVIEW: 0,
          DONE: 0,
        };
        const priorityBreakdown: Record<IssuePriority, number> = {
          LOW: 0,
          MEDIUM: 0,
          HIGH: 0,
          URGENT: 0,
        };

        const perProject = new Map<
          string,
          { total: number; open: number; completed: number; overdue: number }
        >();
        const withDueDates: Array<{ issue: IssueRecord; dueMs: number; overdue: boolean }> = [];

        let openIssues = 0;
        let completedIssues = 0;
        let overdueIssues = 0;

        for (const issue of issues) {
          statusBreakdown[issue.status] += 1;
          priorityBreakdown[issue.priority] += 1;

          const projAgg = perProject.get(issue.projectId) ?? {
            total: 0,
            open: 0,
            completed: 0,
            overdue: 0,
          };
          projAgg.total += 1;

          const overdue =
            issue.status !== "DONE" && issue.dueDate !== null && issue.dueDate.getTime() < nowMs;
          if (issue.status === "DONE") {
            completedIssues += 1;
            projAgg.completed += 1;
          } else {
            openIssues += 1;
            projAgg.open += 1;
            if (overdue) {
              overdueIssues += 1;
              projAgg.overdue += 1;
            }
            if (issue.dueDate) {
              withDueDates.push({ issue, dueMs: issue.dueDate.getTime(), overdue });
            }
          }
          perProject.set(issue.projectId, projAgg);
        }

        withDueDates.sort((a, b) => a.dueMs - b.dueMs);

        const projectSummaries: DashboardProjectProgressItem[] = projects.map((proj) => {
          const agg = perProject.get(proj.id) ?? {
            total: 0,
            open: 0,
            completed: 0,
            overdue: 0,
          };
          return {
            id: proj.id,
            key: proj.key,
            name: proj.name,
            status: proj.status,
            deadline: proj.deadline ? proj.deadline.toISOString() : null,
            totalIssues: agg.total,
            openIssues: agg.open,
            completedIssues: agg.completed,
            overdueIssues: agg.overdue,
            completionRate: agg.total > 0 ? Math.round((agg.completed / agg.total) * 100) : 0,
          };
        });

        const totalIssues = issues.length;
        return {
          workspaceId,
          totalProjects: projects.length,
          activeProjects: projects.filter((p) => p.status === "ACTIVE").length,
          totalIssues,
          openIssues,
          completedIssues,
          overdueIssues,
          completionRate: totalIssues > 0 ? Math.round((completedIssues / totalIssues) * 100) : 0,
          statusBreakdown,
          priorityBreakdown,
          projectSummaries: projectSummaries.slice(0, 10),
          upcomingDeadlines: withDueDates.slice(0, 8).map(({ issue, overdue }) => ({
            id: issue.id,
            key: issue.key,
            title: issue.title,
            priority: issue.priority,
            status: issue.status,
            dueDate: issue.dueDate ? issue.dueDate.toISOString() : "",
            overdue,
          })),
          recentActivities: activities,
          generatedAt: new Date(nowMs).toISOString(),
        };
      },
    );

    return { summary: value, cacheStatus };
  }
}

export function createWorkspaceDashboardRouter(
  projectRepository: ProjectRepository,
  issueRepository: IssueRepository,
  activityRepository: ActivityRepository,
  membershipResolver: WorkspaceMembershipResolver,
  cacheStore: CacheStore = new NoopCacheStore(),
): Router {
  const router = Router({ mergeParams: true });
  const service = new WorkspaceDashboardService(
    projectRepository,
    issueRepository,
    activityRepository,
    cacheStore,
  );

  router.use(
    requireAuth,
    validateRequest({ params: workspaceParamsSchema }),
    requireWorkspaceMember(membershipResolver),
  );

  router.get(
    "/",
    authorize(PERMISSION_POLICIES.ACCESS_WORKSPACE),
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const { workspaceId } = req.params as WorkspaceParams;
        const result = await service.getSummary(workspaceId);
        res.setHeader("X-Cache", result.cacheStatus);
        sendSuccess(req, res, result.summary);
      } catch (error) {
        next(error);
      }
    },
  );

  return router;
}
