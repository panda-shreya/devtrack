import type { IssueStatus } from "@devtrack/shared";
import { arrayMove } from "@dnd-kit/sortable";
import type { IssueDto } from "@/lib/types";
import { computeDropPosition } from "./kanban-position";
import type { ColumnConfig, KanbanIssue } from "./types";

export { computeDropPosition };

export const KANBAN_COLUMNS: readonly ColumnConfig[] = [
  {
    id: "BACKLOG",
    label: "Backlog",
    headerBgClass: "bg-[var(--status-backlog-bg)] border-border-subtle",
    dotColorClass: "bg-status-backlog",
  },
  {
    id: "TODO",
    label: "To do",
    headerBgClass: "bg-[var(--status-todo-bg)] border-border-subtle",
    dotColorClass: "bg-status-todo",
  },
  {
    id: "IN_PROGRESS",
    label: "In Progress",
    headerBgClass: "bg-[var(--status-progress-bg)] border-status-progress/25",
    dotColorClass: "bg-status-progress",
  },
  {
    id: "IN_REVIEW",
    label: "Review",
    headerBgClass: "bg-[var(--status-review-bg)] border-status-review/25",
    dotColorClass: "bg-status-review",
  },
  {
    id: "DONE",
    label: "Completed",
    headerBgClass: "bg-[var(--status-done-bg)] border-status-done/25",
    dotColorClass: "bg-status-done",
  },
];

export const COLUMN_IDS = new Set<IssueStatus>(KANBAN_COLUMNS.map((column) => column.id));

export function isColumnId(value: string): value is IssueStatus {
  return COLUMN_IDS.has(value as IssueStatus);
}

export function formatIssueDueLabel(dueDate: string | null): string {
  if (!dueDate) return "No due date";
  return new Date(dueDate).toLocaleDateString("en-US", {
    month: "short",
    day: "2-digit",
  });
}

export function mapIssueDtoToKanbanIssue(dto: IssueDto): KanbanIssue {
  const category = dto.aiCategory ?? dto.labels[0]?.name ?? dto.type;
  const dueTime = dto.dueDate ? new Date(dto.dueDate).getTime() : null;
  const isOverdue = dueTime !== null && dto.status !== "DONE" && dueTime < Date.now();

  return {
    id: dto.id,
    key: dto.key,
    projectId: dto.projectId,
    projectKey: dto.projectKey,
    title: dto.title,
    description: dto.description || "No description provided.",
    type: dto.type,
    status: dto.status,
    priority: dto.priority,
    severity: dto.severity,
    position: dto.position,
    category,
    dueLabel: formatIssueDueLabel(dto.dueDate),
    isOverdue,
    subtasksDone: 0,
    subtasksTotal: 0,
    commentsCount: 0,
    attachmentsCount: 0,
    assignees:
      dto.assigneeId && dto.assigneeName ? [{ id: dto.assigneeId, name: dto.assigneeName }] : [],
  };
}

/**
 * Pure state transition for Kanban drag-and-drop.
 * Supports dropping onto a column container OR directly onto another issue card.
 */
export function moveKanbanIssue(
  issues: readonly KanbanIssue[],
  activeId: string,
  overId: string,
): KanbanIssue[] {
  if (activeId === overId) return [...issues];

  const activeIndex = issues.findIndex((item) => item.id === activeId);
  if (activeIndex === -1) return [...issues];

  const activeIssue = issues[activeIndex];
  if (!activeIssue) return [...issues];

  // Case 1: Dropped onto an empty/container column ID
  if (isColumnId(overId)) {
    if (activeIssue.status === overId) return [...issues];
    return issues.map((item) => (item.id === activeId ? { ...item, status: overId } : item));
  }

  // Case 2: Dropped onto another issue card
  const overIndex = issues.findIndex((item) => item.id === overId);
  if (overIndex === -1) return [...issues];

  const overIssue = issues[overIndex];
  if (!overIssue) return [...issues];

  const withUpdatedStatus = issues.map((item) =>
    item.id === activeId ? { ...item, status: overIssue.status } : item,
  );

  return arrayMove(withUpdatedStatus, activeIndex, overIndex);
}
