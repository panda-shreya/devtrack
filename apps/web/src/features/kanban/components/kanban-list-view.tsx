import Link from "next/link";
import { AvatarStack } from "@/components/ui/avatar";
import { Badge, PriorityBadge, StatusBadge } from "@/components/ui/badge";
import { KANBAN_COLUMNS } from "../board-utils";
import type { KanbanIssue } from "../types";

/**
 * Grouped issue list view sharing live board state.
 */
export function KanbanListView({ issues }: { issues: readonly KanbanIssue[] }) {
  return (
    <div className="space-y-4">
      {KANBAN_COLUMNS.map((col) => {
        const group = issues.filter((item) => item.status === col.id);
        if (group.length === 0) return null;

        return (
          <div
            key={col.id}
            className="overflow-hidden rounded-card border border-border-subtle bg-surface"
          >
            <div className="flex items-center justify-between border-b border-border-subtle bg-sidebar px-5 py-3">
              <div className="flex items-center gap-2">
                <span className={`h-2 w-2 rounded-full ${col.dotColorClass}`} />
                <span className="text-[13px] font-medium text-txt-primary">{col.label}</span>
                <span className="rounded-full bg-elevated px-2 py-0.5 font-mono text-[10px] text-txt-secondary">
                  {group.length}
                </span>
              </div>
            </div>

            <div className="divide-y divide-border-subtle">
              {group.map((issue) => (
                <div
                  key={issue.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 transition-colors hover:bg-elevated/50"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <Link
                      href={`/issues/${issue.key}`}
                      className="w-16 shrink-0 font-mono text-[11px] text-txt-muted hover:text-accent-hover hover:underline"
                    >
                      {issue.key}
                    </Link>
                    <StatusBadge status={issue.status} />
                    <Link
                      href={`/issues/${issue.key}`}
                      className="truncate text-xs font-medium text-txt-primary hover:text-accent-hover hover:underline"
                    >
                      {issue.title}
                    </Link>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <Badge tone="neutral" className="text-[10px]">
                      {issue.category}
                    </Badge>
                    <PriorityBadge priority={issue.priority} />
                    <span
                      className={`w-20 text-right font-mono text-[11px] ${
                        issue.isOverdue ? "text-danger" : "text-txt-muted"
                      }`}
                    >
                      {issue.dueLabel}
                    </span>
                    <AvatarStack members={issue.assignees} maxVisible={2} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
