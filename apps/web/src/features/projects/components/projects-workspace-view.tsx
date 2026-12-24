"use client";

import { PROJECT_STATUSES, type ProjectStatus } from "@devtrack/shared";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  Calendar,
  FolderKanban,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  UserCheck,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useWorkspaceContext } from "@/components/layout/workspace-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { CardSkeleton } from "@/components/ui/skeleton";
import { KanbanBoardView } from "@/features/kanban/components/kanban-board-view";
import { listProjects } from "@/lib/api/projects.api";
import { getApiErrorMessage } from "@/lib/api-client";
import { CreateProjectModal } from "./create-project-modal";
import { ProjectManagementModal } from "./project-management-modal";

export function ProjectsWorkspaceView() {
  const { activeWorkspace } = useWorkspaceContext();
  const workspaceId = activeWorkspace?.id ?? "";
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<ProjectStatus | "ALL">("ALL");
  const [includeArchived, setIncludeArchived] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [boardProjectId, setBoardProjectId] = useState<string>("ALL");

  const canManageProjects =
    activeWorkspace?.role === "ADMIN" || activeWorkspace?.role === "MANAGER";

  const projectsQuery = useQuery({
    queryKey: ["projects", workspaceId, { search, statusFilter, includeArchived }],
    queryFn: () =>
      listProjects(workspaceId, {
        page: 1,
        limit: 50,
        includeArchived,
        ...(statusFilter !== "ALL" ? { status: statusFilter } : {}),
        ...(search.trim().length > 0 ? { search: search.trim() } : {}),
      }),
    enabled: workspaceId.length > 0,
  });

  const projects = projectsQuery.data?.items ?? [];

  return (
    <section className="space-y-8">
      {/* Live PostgreSQL Projects Directory */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <h1 className="text-[26px] font-medium tracking-tight text-txt-primary">Projects</h1>
              <Badge tone="neutral" className="font-mono text-[10px]">
                {projectsQuery.data?.pagination.total ?? 0} total
              </Badge>
            </div>
            <p className="text-xs text-txt-muted">
              Manage project managers, deadlines, members, and real-time completion stats.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex items-center">
              <Search className="pointer-events-none absolute left-3.5 h-3.5 w-3.5 text-txt-muted" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter projects..."
                className="h-9 w-48 rounded-full border border-border-subtle bg-surface pl-9 pr-4 text-xs text-txt-primary placeholder:text-txt-muted focus:border-border-focus focus:outline-none"
              />
            </div>

            <select
              aria-label="Filter projects by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as ProjectStatus | "ALL")}
              className="h-9 rounded-full border border-border-subtle bg-surface px-3.5 text-xs text-txt-secondary focus:border-border-focus focus:outline-none"
            >
              <option value="ALL">All statuses</option>
              {PROJECT_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>

            <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-full border border-border-subtle bg-surface px-3.5 text-xs text-txt-secondary">
              <input
                type="checkbox"
                checked={includeArchived}
                onChange={(e) => setIncludeArchived(e.target.checked)}
                className="accent-accent-primary"
              />
              <span>Archived</span>
            </label>

            <Button
              variant="primary"
              size="lg"
              leftIcon={<Plus className="h-4 w-4" />}
              disabled={!canManageProjects}
              title={
                canManageProjects
                  ? "Create project"
                  : "Only Workspace Admins or Managers can create projects"
              }
              onClick={() => setCreateOpen(true)}
            >
              New project
            </Button>
          </div>
        </div>

        {projectsQuery.isLoading ? (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            <CardSkeleton />
            <CardSkeleton />
            <CardSkeleton />
          </div>
        ) : projectsQuery.isError ? (
          <EmptyState
            icon={AlertTriangle}
            title="Failed to load projects"
            description={getApiErrorMessage(projectsQuery.error)}
            action={
              <Button
                variant="secondary"
                leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                onClick={() => void projectsQuery.refetch()}
              >
                Retry
              </Button>
            }
          />
        ) : projects.length === 0 ? (
          <EmptyState
            icon={FolderKanban}
            title={
              search.trim() || statusFilter !== "ALL"
                ? "No matching projects"
                : "No projects in this workspace"
            }
            description={
              search.trim() || statusFilter !== "ALL"
                ? "Try clearing your search or status filter."
                : "Create your first project so your team can start creating and tracking issues."
            }
            action={
              canManageProjects && !search.trim() && statusFilter === "ALL" ? (
                <Button
                  variant="primary"
                  size="sm"
                  leftIcon={<Plus className="h-3.5 w-3.5" />}
                  onClick={() => setCreateOpen(true)}
                >
                  Create Project
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {projects.map((project) => (
              <Card key={project.id} className="flex flex-col justify-between gap-4 p-5">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <Badge tone="accent" className="font-mono text-[11px]">
                      {project.key}
                    </Badge>
                    <Badge
                      tone={
                        project.status === "ACTIVE"
                          ? "success"
                          : project.status === "ON_HOLD"
                            ? "warning"
                            : "neutral"
                      }
                    >
                      {project.status}
                    </Badge>
                  </div>
                  <h2 className="text-base font-medium text-txt-primary">{project.name}</h2>
                  <p className="line-clamp-2 text-xs text-txt-secondary">
                    {project.description || "No description provided."}
                  </p>

                  <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-txt-muted">
                    <span className="inline-flex items-center gap-1">
                      <UserCheck className="h-3 w-3" />
                      {project.leadName ?? "No lead"}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3 w-3" />
                      {project.memberCount} members
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3 w-3" />
                      {project.deadline
                        ? new Date(project.deadline).toLocaleDateString("en-US", {
                            month: "short",
                            day: "2-digit",
                          })
                        : "No deadline"}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-border-subtle pt-3 text-[11px] text-txt-muted">
                  <span className="font-mono">{project.issueCount} issues</span>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() =>
                        setBoardProjectId((prev) => (prev === project.id ? "ALL" : project.id))
                      }
                      className={`font-medium transition-colors ${
                        boardProjectId === project.id
                          ? "text-accent-hover underline"
                          : "text-txt-secondary hover:text-txt-primary"
                      }`}
                    >
                      {boardProjectId === project.id ? "Showing Board" : "Board"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedProjectId(project.id)}
                      className="inline-flex items-center gap-1 font-medium text-txt-secondary hover:text-txt-primary"
                    >
                      <Settings2 className="h-3 w-3" />
                      <span>{canManageProjects ? "Manage" : "Overview"}</span>
                    </button>
                    <Link href="/issues" className="font-medium text-accent-hover hover:underline">
                      Issues &rarr;
                    </Link>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* Live PostgreSQL Kanban Board */}
      <div className="border-t border-border-subtle pt-6">
        <KanbanBoardView
          workspaceId={workspaceId}
          projects={projects}
          selectedProjectId={boardProjectId}
          onSelectProject={setBoardProjectId}
        />
      </div>

      {workspaceId ? (
        <>
          <CreateProjectModal
            workspaceId={workspaceId}
            open={createOpen}
            onClose={() => setCreateOpen(false)}
          />
          <ProjectManagementModal
            workspaceId={workspaceId}
            projectId={selectedProjectId}
            canManage={canManageProjects}
            open={selectedProjectId !== null}
            onClose={() => setSelectedProjectId(null)}
          />
        </>
      ) : null}
    </section>
  );
}
