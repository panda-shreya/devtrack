"use client";

import { useDroppable } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import type { IssueStatus } from "@devtrack/shared";
import { Plus } from "lucide-react";
import type { ColumnConfig, KanbanIssue } from "../types";
import { SortableKanbanCard } from "./kanban-card";

export function KanbanColumn({
  column,
  issues,
  onQuickAdd,
}: {
  column: ColumnConfig;
  issues: readonly KanbanIssue[];
  onQuickAdd: (status: IssueStatus) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: column.id,
    data: { type: "column", status: column.id },
  });

  const issueIds = issues.map((item) => item.id);

  return (
    <div
      ref={setNodeRef}
      className={`flex w-64 shrink-0 flex-col rounded-card border bg-surface p-3 transition-colors xl:min-w-0 xl:flex-1 ${
        isOver ? "border-accent-primary bg-accent-soft/20" : "border-border-subtle"
      }`}
    >
      {/* Header */}
      <div className="flex items-center justify-between px-1 pb-3">
        <div className="flex items-center gap-2">
          <span className={`h-2 w-2 rounded-full ${column.dotColorClass}`} />
          <h3 className="text-[13px] font-medium text-txt-primary">{column.label}</h3>
          <span className="rounded-full bg-elevated px-2 py-0.5 font-mono text-[10px] tabular-nums text-txt-secondary">
            {issues.length}
          </span>
        </div>

        <button
          type="button"
          onClick={() => onQuickAdd(column.id)}
          aria-label={`Add task to ${column.label}`}
          className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-border-strong text-txt-secondary transition-colors hover:bg-elevated hover:text-txt-primary"
        >
          <Plus className="h-3.5 w-3.5" strokeWidth={1.75} />
        </button>
      </div>

      {/* Cards list */}
      <SortableContext items={issueIds} strategy={verticalListSortingStrategy}>
        <div className="flex min-h-24 flex-1 flex-col gap-2.5">
          {issues.length === 0 ? (
            <div className="flex flex-1 items-center justify-center rounded-inner border border-dashed border-border-subtle px-3 py-8 text-center text-[11px] text-txt-muted">
              Drop issue here
            </div>
          ) : (
            issues.map((issue) => <SortableKanbanCard key={issue.id} issue={issue} />)
          )}
        </div>
      </SortableContext>

      {/* Footer */}
      <button
        type="button"
        onClick={() => onQuickAdd(column.id)}
        className="mt-3 flex h-8 w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-border-strong bg-transparent text-xs text-txt-muted transition-colors hover:border-accent-primary/60 hover:bg-elevated hover:text-txt-primary"
      >
        <Plus className="h-3.5 w-3.5" strokeWidth={1.75} />
        <span>Add task</span>
      </button>
    </div>
  );
}
