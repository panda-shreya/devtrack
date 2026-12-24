"use client";

import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Calendar, MessageSquare, Paperclip } from "lucide-react";
import Link from "next/link";
import { AvatarStack } from "@/components/ui/avatar";
import { Badge, PriorityBadge } from "@/components/ui/badge";
import type { KanbanIssue } from "../types";

export function KanbanCardContent({
  issue,
  isOverlay = false,
}: {
  issue: KanbanIssue;
  isOverlay?: boolean | undefined;
}) {
  const progressPct =
    issue.subtasksTotal > 0 ? Math.round((issue.subtasksDone / issue.subtasksTotal) * 100) : 0;

  return (
    <div
      className={`rounded-[14px] border bg-elevated p-3.5 transition-colors ${
        isOverlay
          ? "border-accent-primary glow-violet shadow-drag"
          : "border-border-subtle hover:border-border-strong"
      }`}
    >
      {/* Top row: Key + Category + Priority */}
      <div className="flex items-center justify-between gap-2">
        {isOverlay ? (
          <span className="font-mono text-[10px] font-medium text-txt-muted">{issue.key}</span>
        ) : (
          <Link
            href={`/issues/${issue.key}`}
            onPointerDown={(e) => e.stopPropagation()}
            className="font-mono text-[10px] font-medium text-txt-muted transition-colors hover:text-accent-hover hover:underline"
          >
            {issue.key}
          </Link>
        )}
        <div className="flex items-center gap-1.5">
          <Badge tone="neutral" className="text-[10px]">
            {issue.category}
          </Badge>
          <PriorityBadge priority={issue.priority} />
        </div>
      </div>

      {/* Title & 2-line description */}
      <div className="mt-2.5 space-y-1">
        <h4 className="text-[13px] font-medium leading-snug text-txt-primary">{issue.title}</h4>
        <p className="line-clamp-2 text-[11px] leading-relaxed text-txt-secondary">
          {issue.description}
        </p>
      </div>

      {/* Subtask progress bar */}
      {issue.subtasksTotal > 0 ? (
        <div className="mt-3 space-y-1.5">
          <div className="flex items-center justify-between text-[10px] text-txt-muted">
            <span>Subtasks</span>
            <span className="font-mono tabular-nums">
              {issue.subtasksDone}/{issue.subtasksTotal}
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-mutedbg">
            <div
              className={`h-full rounded-full ${
                progressPct === 100 ? "bg-status-done" : "bg-accent-primary"
              }`}
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      ) : null}

      {/* Footer */}
      <div className="mt-3 flex items-center justify-between border-t border-border-subtle pt-2.5">
        <div className="flex items-center gap-2">
          <AvatarStack members={issue.assignees} maxVisible={3} />
          <span
            className={`inline-flex items-center gap-1 font-mono text-[10px] ${
              issue.isOverdue ? "text-danger" : "text-txt-muted"
            }`}
          >
            <Calendar className="h-2.5 w-2.5" strokeWidth={1.75} />
            {issue.dueLabel}
          </span>
        </div>

        <div className="flex items-center gap-2 font-mono text-[10px] text-txt-muted">
          <span className="inline-flex items-center gap-1">
            <Paperclip className="h-2.5 w-2.5" strokeWidth={1.75} />
            {issue.attachmentsCount}
          </span>
          <span className="inline-flex items-center gap-1">
            <MessageSquare className="h-2.5 w-2.5" strokeWidth={1.75} />
            {issue.commentsCount}
          </span>
        </div>
      </div>
    </div>
  );
}

export function SortableKanbanCard({ issue }: { issue: KanbanIssue }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: issue.id,
    data: { type: "issue", status: issue.status },
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      className={`cursor-grab touch-none active:cursor-grabbing ${
        isDragging ? "opacity-30" : "opacity-100"
      }`}
    >
      <KanbanCardContent issue={issue} />
    </div>
  );
}
