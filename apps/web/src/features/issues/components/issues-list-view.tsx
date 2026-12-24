"use client";

import {
  ISSUE_PRIORITIES,
  ISSUE_STATUSES,
  type IssuePriority,
  type IssueStatus,
} from "@devtrack/shared";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, CircleDot, Plus, RefreshCw, Search, Sparkles, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useWorkspaceContext } from "@/components/layout/workspace-shell";
import { Avatar } from "@/components/ui/avatar";
import { Badge, PriorityBadge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { listIssues, listWorkspaceLabels } from "@/lib/api/issues.api";
import { listProjects } from "@/lib/api/projects.api";
import { listWorkspaceMembers } from "@/lib/api/workspaces.api";
import { getApiErrorMessage } from "@/lib/api-client";
import { AiIssueAssistantModal } from "./ai-issue-assistant-modal";
import { CreateIssueModal } from "./create-issue-modal";

type SortMode = "updatedAt" | "priority" | "dueDate";

export function IssuesListView() {
  const { activeWorkspace } = useWorkspaceContext();
  const workspaceId = activeWorkspace?.id ?? "";

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<IssueStatus | "ALL">("ALL");
  const [priorityFilter, setPriorityFilter] = useState<IssuePriority | "ALL">("ALL");
  const [projectFilter, setProjectFilter] = useState<string>("ALL");
  const [assigneeFilter, setAssigneeFilter] = useState<string>("ALL");
  const [labelFilter, setLabelFilter] = useState<string>("ALL");
  const [includeArchived, setIncludeArchived] = useState(false);
  const [sortBy, setSortBy] = useState<SortMode>("updatedAt");
  const [page, setPage] = useState(1);
  const [createOpen, setCreateOpen] = useState(false);
  const [aiDraftOpen, setAiDraftOpen] = useState(false);

  const projectsQuery = useQuery({
    queryKey: ["projects", workspaceId, "selector"],
    queryFn: () => listProjects(workspaceId, { page: 1, limit: 100 }),
    enabled: workspaceId.length > 0,
  });

  const membersQuery = useQuery({
    queryKey: ["workspace-members", workspaceId],
    queryFn: () => listWorkspaceMembers(workspaceId),
    enabled: workspaceId.length > 0,
  });

  const labelsQuery = useQuery({
    queryKey: ["workspace-labels", workspaceId],
    queryFn: () => listWorkspaceLabels(workspaceId),
    enabled: workspaceId.length > 0,
  });

  const issuesQuery = useQuery({
    queryKey: [
      "issues",
      workspaceId,
      {
        searchQuery,
        statusFilter,
        priorityFilter,
        projectFilter,
        assigneeFilter,
        labelFilter,
        includeArchived,
        sortBy,
        page,
      },
    ],
    queryFn: () =>
      listIssues(workspaceId, {
        page,
        limit: 20,
        sortBy,
        sortOrder: sortBy === "dueDate" ? "asc" : "desc",
        includeArchived,
        ...(projectFilter !== "ALL" ? { projectId: projectFilter } : {}),
        ...(statusFilter !== "ALL" ? { status: statusFilter } : {}),
        ...(priorityFilter !== "ALL" ? { priority: priorityFilter } : {}),
        ...(assigneeFilter !== "ALL" ? { assigneeId: assigneeFilter } : {}),
        ...(labelFilter !== "ALL" ? { label: labelFilter } : {}),
        ...(searchQuery.trim().length > 0 ? { search: searchQuery.trim() } : {}),
      }),
    enabled: workspaceId.length > 0,
  });

  const projects = projectsQuery.data?.items ?? [];
  const members = membersQuery.data ?? [];
  const labels = labelsQuery.data ?? [];
  const issues = issuesQuery.data?.items ?? [];
  const pagination = issuesQuery.data?.pagination;

  const hasFilters =
    searchQuery.trim().length > 0 ||
    statusFilter !== "ALL" ||
    priorityFilter !== "ALL" ||
    projectFilter !== "ALL" ||
    assigneeFilter !== "ALL" ||
    labelFilter !== "ALL" ||
    includeArchived;

  const clearFilters = () => {
    setSearchQuery("");
    setStatusFilter("ALL");
    setPriorityFilter("ALL");
    setProjectFilter("ALL");
    setAssigneeFilter("ALL");
    setLabelFilter("ALL");
    setIncludeArchived(false);
    setPage(1);
  };

  return (
    <section className="space-y-5">
      {/* Page Title Row */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <h1 className="text-[26px] font-medium tracking-tight text-txt-primary">Issues</h1>
            <Badge tone="neutral" className="font-mono text-[10px]">
              {pagination?.total ?? 0} total
            </Badge>
          </div>
          <p className="text-xs text-txt-muted">
            Inspect properties, filter by assignee or label, and manage issue lifecycles.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="secondary"
            size="lg"
            leftIcon={<Sparkles className="h-4 w-4 text-accent-hover" />}
            onClick={() => setAiDraftOpen(true)}
          >
            AI Draft
          </Button>
          <Button
            variant="primary"
            size="lg"
            leftIcon={<Plus className="h-4 w-4" />}
            onClick={() => setCreateOpen(true)}
          >
            New issue
          </Button>
        </div>
      </div>

      {/* Filter & Sort Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex items-center">
            <Search className="pointer-events-none absolute left-3.5 h-3.5 w-3.5 text-txt-muted" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search key, title, or description..."
              className="h-9 w-56 rounded-full border border-border-subtle bg-surface pl-9 pr-4 text-xs text-txt-primary placeholder:text-txt-muted focus:border-border-focus focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter by project"
            value={projectFilter}
            onChange={(e) => {
              setProjectFilter(e.target.value);
              setPage(1);
            }}
            className="h-9 rounded-full border border-border-subtle bg-surface px-3.5 text-xs text-txt-secondary focus:border-border-focus focus:outline-none"
          >
            <option value="ALL">All projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.key} — {p.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as IssueStatus | "ALL");
              setPage(1);
            }}
            className="h-9 rounded-full border border-border-subtle bg-surface px-3.5 text-xs text-txt-secondary focus:border-border-focus focus:outline-none"
          >
            <option value="ALL">All statuses</option>
            {ISSUE_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by priority"
            value={priorityFilter}
            onChange={(e) => {
              setPriorityFilter(e.target.value as IssuePriority | "ALL");
              setPage(1);
            }}
            className="h-9 rounded-full border border-border-subtle bg-surface px-3.5 text-xs text-txt-secondary focus:border-border-focus focus:outline-none"
          >
            <option value="ALL">All priorities</option>
            {ISSUE_PRIORITIES.map((pr) => (
              <option key={pr} value={pr}>
                {pr}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by assignee"
            value={assigneeFilter}
            onChange={(e) => {
              setAssigneeFilter(e.target.value);
              setPage(1);
            }}
            className="h-9 rounded-full border border-border-subtle bg-surface px-3.5 text-xs text-txt-secondary focus:border-border-focus focus:outline-none"
          >
            <option value="ALL">All assignees</option>
            {members.map((m) => (
              <option key={m.userId} value={m.userId}>
                {m.user.name}
              </option>
            ))}
          </select>

          {labels.length > 0 ? (
            <select
              aria-label="Filter by label"
              value={labelFilter}
              onChange={(e) => {
                setLabelFilter(e.target.value);
                setPage(1);
              }}
              className="h-9 rounded-full border border-border-subtle bg-surface px-3.5 text-xs text-txt-secondary focus:border-border-focus focus:outline-none"
            >
              <option value="ALL">All labels</option>
              {labels.map((lbl) => (
                <option key={lbl.id} value={lbl.name}>
                  #{lbl.name}
                </option>
              ))}
            </select>
          ) : null}

          <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-full border border-border-subtle bg-surface px-3.5 text-xs text-txt-secondary">
            <input
              type="checkbox"
              checked={includeArchived}
              onChange={(e) => {
                setIncludeArchived(e.target.checked);
                setPage(1);
              }}
              className="accent-accent-primary"
            />
            <span>Archived</span>
          </label>

          {hasFilters ? (
            <Button
              variant="ghost"
              size="sm"
              leftIcon={<X className="h-3.5 w-3.5" />}
              onClick={clearFilters}
            >
              Clear
            </Button>
          ) : null}
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs text-txt-muted">Sort</span>
          <select
            aria-label="Sort issues"
            value={sortBy}
            onChange={(e) => {
              setSortBy(e.target.value as SortMode);
              setPage(1);
            }}
            className="h-9 rounded-full border border-border-subtle bg-surface px-3.5 text-xs text-txt-secondary focus:border-border-focus focus:outline-none"
          >
            <option value="updatedAt">Recently updated</option>
            <option value="priority">Highest priority</option>
            <option value="dueDate">Earliest due date</option>
          </select>
        </div>
      </div>

      {/* Loading, Error, Empty, or Table State */}
      {issuesQuery.isLoading ? (
        <div className="space-y-2 rounded-card border border-border-subtle bg-surface p-4">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      ) : issuesQuery.isError ? (
        <EmptyState
          icon={AlertTriangle}
          title="Unable to load issues"
          description={getApiErrorMessage(issuesQuery.error)}
          action={
            <Button
              variant="secondary"
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              onClick={() => void issuesQuery.refetch()}
            >
              Retry
            </Button>
          }
        />
      ) : issues.length === 0 ? (
        <EmptyState
          icon={CircleDot}
          title={hasFilters ? "No matching issues" : "No issues in this workspace yet"}
          description={
            hasFilters
              ? "Adjust your filters or clear search terms to see tracked issues."
              : projects.length === 0
                ? "Create your first project first, then start tracking bugs and tasks here."
                : "Create your first issue to start tracking work in this workspace."
          }
          action={
            hasFilters ? (
              <Button variant="secondary" size="sm" onClick={clearFilters}>
                Reset filters
              </Button>
            ) : projects.length === 0 ? (
              <Link
                href="/projects"
                className="inline-flex h-8 items-center rounded-full border border-white/20 bg-gradient-to-b from-[#a594ff] to-[#7b61ff] px-3 text-xs font-medium text-white"
              >
                Create a project first
              </Link>
            ) : (
              <Button variant="primary" size="sm" onClick={() => setCreateOpen(true)}>
                New issue
              </Button>
            )
          }
        />
      ) : (
        <div className="space-y-3">
          <div className="overflow-x-auto rounded-card border border-border-subtle bg-surface">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-border-subtle bg-sidebar text-[11px] font-medium text-txt-muted">
                  <th className="py-3 pl-5 pr-3">Key</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-3 py-3">Issue</th>
                  <th className="px-3 py-3">Priority</th>
                  <th className="px-3 py-3">Assignee</th>
                  <th className="py-3 pl-3 pr-5 text-right">Due</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {issues.map((issue) => {
                  const isOverdue =
                    issue.status !== "DONE" &&
                    issue.dueDate !== null &&
                    new Date(issue.dueDate).getTime() < Date.now();
                  return (
                    <tr key={issue.id} className="group transition-colors hover:bg-elevated/50">
                      <td className="py-3.5 pl-5 pr-3 font-mono text-[11px] text-txt-muted">
                        <Link
                          href={`/issues/${issue.key}`}
                          className="hover:text-accent-hover hover:underline"
                        >
                          {issue.key}
                        </Link>
                      </td>

                      <td className="px-3 py-3.5">
                        <StatusBadge status={issue.status} />
                      </td>

                      <td className="max-w-md px-3 py-3.5">
                        <Link
                          href={`/issues/${issue.key}`}
                          className="block truncate font-medium text-txt-primary group-hover:text-accent-hover"
                        >
                          {issue.title}
                        </Link>
                        {issue.aiCategory || issue.labels.length > 0 ? (
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            {issue.aiCategory ? (
                              <Badge tone="accent" className="text-[10px]">
                                {issue.aiCategory}
                              </Badge>
                            ) : null}
                            {issue.labels.map((label) => (
                              <span key={label.id} className="font-mono text-[10px] text-txt-muted">
                                #{label.name}
                              </span>
                            ))}
                          </div>
                        ) : null}
                      </td>

                      <td className="px-3 py-3.5">
                        <PriorityBadge priority={issue.priority} />
                      </td>

                      <td className="px-3 py-3.5">
                        {issue.assigneeName ? (
                          <div className="flex items-center gap-2">
                            <Avatar name={issue.assigneeName} size="sm" />
                            <span className="hidden text-txt-secondary md:inline">
                              {issue.assigneeName}
                            </span>
                          </div>
                        ) : (
                          <span className="text-txt-muted">Unassigned</span>
                        )}
                      </td>

                      <td
                        className={`py-3.5 pl-3 pr-5 text-right font-mono text-[11px] tabular-nums ${
                          isOverdue ? "text-danger" : "text-txt-muted"
                        }`}
                      >
                        {issue.dueDate
                          ? new Date(issue.dueDate).toLocaleDateString("en-US", {
                              month: "short",
                              day: "2-digit",
                            })
                          : "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {pagination && pagination.totalPages > 1 ? (
            <div className="flex items-center justify-between text-xs text-txt-muted">
              <span>
                Page {pagination.page} of {pagination.totalPages} ({pagination.total} issues)
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={pagination.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={pagination.page >= pagination.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      )}

      {workspaceId ? (
        <>
          <CreateIssueModal
            workspaceId={workspaceId}
            projects={projects}
            open={createOpen}
            onClose={() => setCreateOpen(false)}
          />
          <AiIssueAssistantModal
            workspaceId={workspaceId}
            projects={projects}
            open={aiDraftOpen}
            onClose={() => setAiDraftOpen(false)}
          />
        </>
      ) : null}
    </section>
  );
}
