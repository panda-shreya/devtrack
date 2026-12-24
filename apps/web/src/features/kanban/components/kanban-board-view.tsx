"use client";

import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCorners,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { ISSUE_PRIORITIES, type IssuePriority, type IssueStatus } from "@devtrack/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ChevronDown,
  FolderKanban,
  Kanban,
  List,
  Plus,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { AvatarStack } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { SegmentedTabs, type SegmentedTabItem } from "@/components/ui/segmented-tabs";
import { CardSkeleton } from "@/components/ui/skeleton";
import { listIssues, updateIssue } from "@/lib/api/issues.api";
import { listWorkspaceMembers } from "@/lib/api/workspaces.api";
import { getApiErrorMessage } from "@/lib/api-client";
import type { IssueDto, PaginationMeta, ProjectDto } from "@/lib/types";
import {
  KANBAN_COLUMNS,
  computeDropPosition,
  mapIssueDtoToKanbanIssue,
  moveKanbanIssue,
} from "../board-utils";
import type { KanbanIssue } from "../types";
import { KanbanCardContent } from "./kanban-card";
import { KanbanColumn } from "./kanban-column";
import { KanbanListView } from "./kanban-list-view";
import { QuickTaskModal } from "./quick-task-modal";

type BoardViewMode = "kanban" | "list";

const VIEW_TABS: readonly SegmentedTabItem<BoardViewMode>[] = [
  { value: "kanban", label: "Board", icon: Kanban },
  { value: "list", label: "List", icon: List },
];

export function KanbanBoardView({
  workspaceId,
  projects,
  selectedProjectId = "ALL",
  onSelectProject,
}: {
  workspaceId: string;
  projects: readonly ProjectDto[];
  selectedProjectId?: string;
  onSelectProject?: (projectId: string) => void;
}) {
  const queryClient = useQueryClient();
  const [viewMode, setViewMode] = useState<BoardViewMode>("kanban");
  const [searchQuery, setSearchQuery] = useState("");
  const [priorityFilter, setPriorityFilter] = useState<IssuePriority | "ALL">("ALL");
  const [assigneeFilter, setAssigneeFilter] = useState<string>("ALL");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [priorityMenuOpen, setPriorityMenuOpen] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalDefaultStatus, setModalDefaultStatus] = useState<IssueStatus>("TODO");
  const [dragItems, setDragItems] = useState<KanbanIssue[] | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const dragOriginRef = useRef<{ snapshot: KanbanIssue[]; issue: KanbanIssue } | null>(null);

  const activeProjects = useMemo(
    () => projects.filter((project) => project.status !== "ARCHIVED"),
    [projects],
  );

  const projectFilter = selectedProjectId || "ALL";
  const selectedProject = activeProjects.find((project) => project.id === projectFilter);

  const boardQueryKey = ["issues", workspaceId, "board", projectFilter] as const;

  const issuesQuery = useQuery({
    queryKey: boardQueryKey,
    queryFn: () =>
      listIssues(workspaceId, {
        page: 1,
        limit: 100,
        sortBy: "position",
        sortOrder: "asc",
        ...(projectFilter !== "ALL" ? { projectId: projectFilter } : {}),
      }),
    enabled: workspaceId.length > 0,
  });

  const membersQuery = useQuery({
    queryKey: ["workspace-members", workspaceId],
    queryFn: () => listWorkspaceMembers(workspaceId),
    enabled: workspaceId.length > 0,
  });

  const serverIssues = useMemo(
    () => (issuesQuery.data?.items ?? []).map(mapIssueDtoToKanbanIssue),
    [issuesQuery.data],
  );

  const displayedIssues = dragItems ?? serverIssues;

  const moveMutation = useMutation({
    mutationFn: (input: { issueId: string; status: IssueStatus; position: number }) =>
      updateIssue(workspaceId, input.issueId, {
        status: input.status,
        position: input.position,
      }),
    onMutate: async (variables) => {
      setSyncError(null);
      await queryClient.cancelQueries({ queryKey: ["issues", workspaceId] });

      const previousData = queryClient.getQueryData<{
        items: IssueDto[];
        pagination: PaginationMeta;
      }>(boardQueryKey);

      queryClient.setQueryData<{ items: IssueDto[]; pagination: PaginationMeta }>(
        boardQueryKey,
        (old) => {
          if (!old) return old;
          return {
            ...old,
            items: old.items
              .map((item) =>
                item.id === variables.issueId
                  ? { ...item, status: variables.status, position: variables.position }
                  : item,
              )
              .sort((a, b) => a.position - b.position),
          };
        },
      );

      return { previousData };
    },
    onError: (err, _variables, context) => {
      if (context?.previousData) {
        queryClient.setQueryData(boardQueryKey, context.previousData);
      }
      setDragItems(null);
      setSyncError(getApiErrorMessage(err));
    },
    onSettled: async () => {
      setDragItems(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["issues", workspaceId] }),
        queryClient.invalidateQueries({ queryKey: ["projects", workspaceId] }),
      ]);
    },
  });

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const filteredIssues = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return displayedIssues.filter((issue) => {
      if (priorityFilter !== "ALL" && issue.priority !== priorityFilter) {
        return false;
      }
      if (assigneeFilter === "UNASSIGNED" && issue.assignees.length > 0) {
        return false;
      }
      if (
        assigneeFilter !== "ALL" &&
        assigneeFilter !== "UNASSIGNED" &&
        !issue.assignees.some((member) => member.id === assigneeFilter)
      ) {
        return false;
      }
      if (!query) return true;
      return (
        issue.key.toLowerCase().includes(query) ||
        issue.title.toLowerCase().includes(query) ||
        issue.category.toLowerCase().includes(query)
      );
    });
  }, [displayedIssues, priorityFilter, assigneeFilter, searchQuery]);

  const activeIssue = useMemo(
    () => (activeId ? (displayedIssues.find((item) => item.id === activeId) ?? null) : null),
    [activeId, displayedIssues],
  );

  const hasActiveFilters =
    searchQuery.trim().length > 0 || priorityFilter !== "ALL" || assigneeFilter !== "ALL";

  const openAddModal = (status: IssueStatus) => {
    setModalDefaultStatus(status);
    setModalOpen(true);
  };

  const resetFilters = () => {
    setSearchQuery("");
    setPriorityFilter("ALL");
    setAssigneeFilter("ALL");
  };

  const handleDragStart = (event: DragStartEvent) => {
    const id = String(event.active.id);
    const originIssue = displayedIssues.find((item) => item.id === id);
    dragOriginRef.current = originIssue ? { snapshot: displayedIssues, issue: originIssue } : null;
    setActiveId(id);
    setDragItems(displayedIssues);
  };

  const handleDragOver = (event: DragOverEvent) => {
    const { active, over } = event;
    if (!over) return;
    const activeKey = String(active.id);
    const overKey = String(over.id);
    if (activeKey === overKey) return;

    setDragItems((prev) => moveKanbanIssue(prev ?? serverIssues, activeKey, overKey));
  };

  const handleDragCancel = () => {
    dragOriginRef.current = null;
    setActiveId(null);
    setDragItems(null);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    const origin = dragOriginRef.current;
    dragOriginRef.current = null;
    setActiveId(null);

    if (!over || !origin) {
      setDragItems(null);
      return;
    }

    const activeKey = String(active.id);
    const overKey = String(over.id);
    const finalBoard = moveKanbanIssue(dragItems ?? origin.snapshot, activeKey, overKey);
    const movedIssue = finalBoard.find((item) => item.id === activeKey);
    if (!movedIssue) {
      setDragItems(null);
      return;
    }

    const originColumnIds = origin.snapshot
      .filter((item) => item.status === movedIssue.status)
      .map((item) => item.id);
    const finalColumnItems = finalBoard.filter((item) => item.status === movedIssue.status);
    const targetIndex = finalColumnItems.findIndex((item) => item.id === activeKey);
    const originIndexInTargetColumn = originColumnIds.indexOf(activeKey);

    const changed =
      movedIssue.status !== origin.issue.status || originIndexInTargetColumn !== targetIndex;

    if (!changed) {
      setDragItems(null);
      return;
    }

    const nextPosition = computeDropPosition(finalColumnItems, activeKey, targetIndex);
    setDragItems(
      finalBoard.map((item) =>
        item.id === activeKey ? { ...item, position: nextPosition } : item,
      ),
    );
    moveMutation.mutate({
      issueId: activeKey,
      status: movedIssue.status,
      position: nextPosition,
    });
  };

  const workspaceAvatars = useMemo(
    () =>
      (membersQuery.data ?? []).map((member) => ({
        id: member.userId,
        name: member.user.name,
      })),
    [membersQuery.data],
  );

  return (
    <section className="space-y-6">
      {/* Project Board Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-accent-glow/30 bg-accent-primary/15 text-accent-hover">
            <FolderKanban className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-[22px] font-medium tracking-tight text-txt-primary">
                {selectedProject ? selectedProject.name : "Workspace Board"}
              </h2>
              <Badge tone="neutral" className="font-mono text-[10px]">
                {selectedProject ? selectedProject.key : `${activeProjects.length} projects`}
              </Badge>
              {moveMutation.isPending ? (
                <Badge tone="accent" className="text-[10px]">
                  Syncing changes...
                </Badge>
              ) : null}
            </div>
            <p className="font-mono text-[11px] text-txt-muted">
              {selectedProject?.deadline
                ? `Deadline: ${new Date(selectedProject.deadline).toLocaleDateString("en-US", {
                    month: "short",
                    day: "2-digit",
                    year: "numeric",
                  })}`
                : "PostgreSQL-persisted Kanban board with optimistic updates"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {workspaceAvatars.length > 0 ? (
            <AvatarStack members={workspaceAvatars} maxVisible={4} />
          ) : null}
          <Button
            variant="primary"
            size="lg"
            leftIcon={<Plus className="h-4 w-4" />}
            onClick={() => openAddModal("TODO")}
            disabled={activeProjects.length === 0}
          >
            New task
          </Button>
        </div>
      </div>

      {/* Optimistic Rollback / Mutation Error Banner */}
      {syncError ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-danger/30 bg-danger/10 px-4 py-2.5 text-xs text-danger"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>Failed to save board change (changes reverted): {syncError}</span>
          </div>
          <button
            type="button"
            onClick={() => setSyncError(null)}
            className="rounded-lg px-2 py-1 text-[11px] font-medium hover:bg-danger/20"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {/* View Switcher & Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedTabs
          items={VIEW_TABS}
          value={viewMode}
          onChange={setViewMode}
          ariaLabel="Project views"
        />

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter board by project"
            value={projectFilter}
            onChange={(e) => onSelectProject?.(e.target.value)}
            className="h-9 rounded-full border border-border-subtle bg-surface px-3.5 text-xs text-txt-secondary focus:border-border-focus focus:outline-none"
          >
            <option value="ALL">All projects</option>
            {activeProjects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.key} — {project.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter board by assignee"
            value={assigneeFilter}
            onChange={(e) => setAssigneeFilter(e.target.value)}
            className="h-9 rounded-full border border-border-subtle bg-surface px-3.5 text-xs text-txt-secondary focus:border-border-focus focus:outline-none"
          >
            <option value="ALL">All assignees</option>
            <option value="UNASSIGNED">Unassigned</option>
            {(membersQuery.data ?? []).map((member) => (
              <option key={member.userId} value={member.userId}>
                {member.user.name}
              </option>
            ))}
          </select>

          <div className="relative flex items-center">
            <Search className="pointer-events-none absolute left-3.5 h-3.5 w-3.5 text-txt-muted" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter issues..."
              className="h-9 w-48 rounded-full border border-border-subtle bg-surface pl-9 pr-4 text-xs text-txt-primary placeholder:text-txt-muted focus:border-border-focus focus:outline-none"
            />
          </div>

          <div className="relative">
            <button
              type="button"
              aria-label="Filter by priority"
              aria-expanded={priorityMenuOpen}
              onClick={() => setPriorityMenuOpen((prev) => !prev)}
              className="inline-flex h-9 items-center gap-2 rounded-full border border-border-subtle bg-surface px-3.5 text-xs text-txt-secondary transition-colors hover:border-border-strong hover:text-txt-primary"
            >
              <span>{priorityFilter === "ALL" ? "All priorities" : priorityFilter}</span>
              <ChevronDown className="h-3.5 w-3.5 text-txt-muted" />
            </button>

            {priorityMenuOpen ? (
              <div className="absolute right-0 top-11 z-30 w-40 rounded-inner border border-border-strong bg-surface p-1 shadow-drag">
                {(["ALL", ...ISSUE_PRIORITIES] as const).map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => {
                      setPriorityFilter(option);
                      setPriorityMenuOpen(false);
                    }}
                    className={`flex w-full items-center justify-between rounded-lg px-3 py-1.5 text-left text-xs transition-colors ${
                      priorityFilter === option
                        ? "bg-elevated font-medium text-txt-primary"
                        : "text-txt-secondary hover:bg-elevated/60 hover:text-txt-primary"
                    }`}
                  >
                    <span>{option === "ALL" ? "All priorities" : option}</span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          {hasActiveFilters ? (
            <Button
              variant="ghost"
              size="sm"
              leftIcon={<X className="h-3.5 w-3.5" />}
              onClick={resetFilters}
            >
              Clear
            </Button>
          ) : null}
        </div>
      </div>

      {/* Main Board or List States */}
      {issuesQuery.isLoading ? (
        <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-5">
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
        </div>
      ) : issuesQuery.isError ? (
        <EmptyState
          icon={AlertTriangle}
          title="Unable to load board issues"
          description={getApiErrorMessage(issuesQuery.error)}
          action={
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              onClick={() => void issuesQuery.refetch()}
            >
              Retry
            </Button>
          }
        />
      ) : activeProjects.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title="No active projects in this workspace"
          description="Create an active project above to start planning work on the Kanban board."
        />
      ) : displayedIssues.length === 0 ? (
        <EmptyState
          icon={Kanban}
          title="No issues on this board yet"
          description="Create your first task or bug report to populate the workflow columns."
          action={
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              onClick={() => openAddModal("TODO")}
            >
              Create first task
            </Button>
          }
        />
      ) : filteredIssues.length === 0 ? (
        <EmptyState
          icon={Search}
          title="No matching tasks found"
          description="Clear your search query, assignee filter, or priority filter to view board issues."
          action={
            <Button variant="secondary" size="sm" onClick={resetFilters}>
              Reset filters
            </Button>
          }
        />
      ) : viewMode === "list" ? (
        <KanbanListView issues={filteredIssues} />
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragStart={handleDragStart}
          onDragOver={handleDragOver}
          onDragCancel={handleDragCancel}
          onDragEnd={handleDragEnd}
        >
          <div className="flex gap-3 overflow-x-auto pb-4">
            {KANBAN_COLUMNS.map((column) => (
              <KanbanColumn
                key={column.id}
                column={column}
                issues={filteredIssues.filter((issue) => issue.status === column.id)}
                onQuickAdd={openAddModal}
              />
            ))}
          </div>

          <DragOverlay>
            {activeIssue ? <KanbanCardContent issue={activeIssue} isOverlay /> : null}
          </DragOverlay>
        </DndContext>
      )}

      <QuickTaskModal
        open={modalOpen}
        workspaceId={workspaceId}
        projects={activeProjects}
        activeProjectId={projectFilter}
        defaultStatus={modalDefaultStatus}
        onClose={() => setModalOpen(false)}
      />
    </section>
  );
}
