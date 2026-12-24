import type { IssueRecord, IssueRepository } from "../issues/repository.js";
import type { ProjectRecord, ProjectRepository } from "../projects/repository.js";
import { NotFoundError } from "../../utils/errors.js";

export interface SnapshotIssueItemRecord {
  key: string;
  title: string;
  status: string;
  priority: string;
  severity: string;
  assigneeName: string | null;
  dueDate: string | null;
  daysOverdue: number | null;
}

export interface DeveloperWorkloadRecord {
  developerName: string;
  openIssues: number;
  urgentIssues: number;
  overdueIssues: number;
}

export interface ProjectSummarySnapshotRecord {
  key: string;
  name: string;
  status: string;
  deadline: string | null;
  totalIssues: number;
  openIssues: number;
  overdueIssues: number;
}

export interface ProjectContextSnapshotRecord {
  scopeLabel: string;
  generatedAt: string;
  totalIssues: number;
  openIssues: number;
  completedIssues: number;
  overdueIssuesCount: number;
  statusCounts: Record<string, number>;
  urgentIssues: SnapshotIssueItemRecord[];
  overdueIssues: SnapshotIssueItemRecord[];
  workloadByDeveloper: DeveloperWorkloadRecord[];
  projects: ProjectSummarySnapshotRecord[];
}

function isOverdue(issue: IssueRecord, nowMs: number): boolean {
  return issue.status !== "DONE" && issue.dueDate !== null && issue.dueDate.getTime() < nowMs;
}

function daysOverdue(issue: IssueRecord, nowMs: number): number | null {
  if (!isOverdue(issue, nowMs) || !issue.dueDate) return null;
  return Math.max(1, Math.ceil((nowMs - issue.dueDate.getTime()) / (24 * 60 * 60 * 1000)));
}

function toSnapshotItem(issue: IssueRecord, nowMs: number): SnapshotIssueItemRecord {
  return {
    key: issue.key,
    title: issue.title,
    status: issue.status,
    priority: issue.priority,
    severity: issue.severity,
    assigneeName: issue.assigneeName,
    dueDate: issue.dueDate ? issue.dueDate.toISOString().slice(0, 10) : null,
    daysOverdue: daysOverdue(issue, nowMs),
  };
}

export async function buildAuthorizedProjectContextSnapshot(
  workspaceId: string,
  projectRepository: ProjectRepository,
  issueRepository: IssueRepository,
  projectId?: string,
): Promise<ProjectContextSnapshotRecord> {
  let scopedProject: ProjectRecord | null = null;
  if (projectId) {
    scopedProject = await projectRepository.findById(workspaceId, projectId);
    if (!scopedProject) {
      throw new NotFoundError("Project was not found in this workspace");
    }
  }

  const [{ items: workspaceProjects }, { items: issues }] = await Promise.all([
    projectRepository.list({
      workspaceId,
      page: 1,
      limit: 30,
      includeArchived: false,
      sortBy: "updatedAt",
      sortOrder: "desc",
    }),
    issueRepository.list({
      workspaceId,
      ...(projectId ? { projectId } : {}),
      page: 1,
      limit: 100,
      includeArchived: false,
      sortBy: "updatedAt",
      sortOrder: "desc",
    }),
  ]);

  const nowMs = Date.now();
  const statusCounts: Record<string, number> = {
    BACKLOG: 0,
    TODO: 0,
    IN_PROGRESS: 0,
    IN_REVIEW: 0,
    DONE: 0,
  };

  let openIssues = 0;
  let completedIssues = 0;
  let overdueIssuesCount = 0;

  const urgentItems: IssueRecord[] = [];
  const overdueItems: IssueRecord[] = [];
  const workloadMap = new Map<string, DeveloperWorkloadRecord>();
  const projectCounts = new Map<string, { total: number; open: number; overdue: number }>();

  for (const issue of issues) {
    statusCounts[issue.status] = (statusCounts[issue.status] ?? 0) + 1;

    const projAgg = projectCounts.get(issue.projectId) ?? { total: 0, open: 0, overdue: 0 };
    projAgg.total += 1;

    const overdue = isOverdue(issue, nowMs);
    if (issue.status === "DONE") {
      completedIssues += 1;
    } else {
      openIssues += 1;
      projAgg.open += 1;

      if (overdue) {
        overdueIssuesCount += 1;
        projAgg.overdue += 1;
        overdueItems.push(issue);
      }

      const urgentFlag = issue.priority === "URGENT" || issue.severity === "CRITICAL";
      if (urgentFlag) {
        urgentItems.push(issue);
      }

      const devKey = issue.assigneeName ?? "Unassigned";
      const devEntry = workloadMap.get(devKey) ?? {
        developerName: devKey,
        openIssues: 0,
        urgentIssues: 0,
        overdueIssues: 0,
      };
      devEntry.openIssues += 1;
      if (urgentFlag) devEntry.urgentIssues += 1;
      if (overdue) devEntry.overdueIssues += 1;
      workloadMap.set(devKey, devEntry);
    }

    projectCounts.set(issue.projectId, projAgg);
  }

  urgentItems.sort((a, b) => {
    const score = (i: IssueRecord) =>
      (i.priority === "URGENT" ? 2 : 0) + (i.severity === "CRITICAL" ? 1 : 0);
    return score(b) - score(a);
  });

  overdueItems.sort((a, b) => {
    const aMs = a.dueDate?.getTime() ?? nowMs;
    const bMs = b.dueDate?.getTime() ?? nowMs;
    return aMs - bMs;
  });

  const workloadByDeveloper = Array.from(workloadMap.values()).sort(
    (a, b) =>
      b.openIssues - a.openIssues ||
      b.urgentIssues - a.urgentIssues ||
      b.overdueIssues - a.overdueIssues,
  );

  const visibleProjects = scopedProject ? [scopedProject] : workspaceProjects;
  const projects: ProjectSummarySnapshotRecord[] = visibleProjects.map((proj) => {
    const agg = projectCounts.get(proj.id) ?? { total: 0, open: 0, overdue: 0 };
    return {
      key: proj.key,
      name: proj.name,
      status: proj.status,
      deadline: proj.deadline ? proj.deadline.toISOString().slice(0, 10) : null,
      totalIssues: agg.total,
      openIssues: agg.open,
      overdueIssues: agg.overdue,
    };
  });

  return {
    scopeLabel: scopedProject ? `${scopedProject.key} — ${scopedProject.name}` : "Workspace-wide",
    generatedAt: new Date(nowMs).toISOString(),
    totalIssues: issues.length,
    openIssues,
    completedIssues,
    overdueIssuesCount,
    statusCounts,
    urgentIssues: urgentItems.slice(0, 25).map((item) => toSnapshotItem(item, nowMs)),
    overdueIssues: overdueItems.slice(0, 25).map((item) => toSnapshotItem(item, nowMs)),
    workloadByDeveloper: workloadByDeveloper.slice(0, 30),
    projects: projects.slice(0, 30),
  };
}
