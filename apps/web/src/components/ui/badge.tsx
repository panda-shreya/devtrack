import type { IssuePriority, IssueStatus } from "@devtrack/shared";
import { AlertCircle, Check, Circle, CircleDashed, Clock, Eye } from "lucide-react";
import type { ReactNode } from "react";

export type BadgeTone = "neutral" | "accent" | "info" | "warning" | "success" | "danger";

const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral: "bg-elevated text-txt-secondary border-border-subtle",
  accent: "bg-accent-soft text-accent-hover border-accent-primary/30",
  info: "bg-[var(--status-progress-bg)] text-accent-hover border-status-progress/25",
  warning: "bg-[var(--status-review-bg)] text-status-review border-status-review/25",
  success: "bg-[var(--status-done-bg)] text-status-done border-status-done/25",
  danger: "bg-danger-bg text-danger border-danger-border",
};

export function Badge({
  tone = "neutral",
  className = "",
  children,
}: {
  tone?: BadgeTone | undefined;
  className?: string | undefined;
  children: ReactNode;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium leading-none tracking-tight ${TONE_CLASSES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

const STATUS_META: Record<IssueStatus, { label: string; tone: BadgeTone; icon: typeof Circle }> = {
  BACKLOG: { label: "Backlog", tone: "neutral", icon: CircleDashed },
  TODO: { label: "To do", tone: "neutral", icon: Circle },
  IN_PROGRESS: { label: "In Progress", tone: "info", icon: Clock },
  IN_REVIEW: { label: "Review", tone: "warning", icon: Eye },
  DONE: { label: "Completed", tone: "success", icon: Check },
};

export function StatusBadge({ status }: { status: IssueStatus }) {
  const meta = STATUS_META[status];
  const Icon = meta.icon;

  return (
    <Badge tone={meta.tone}>
      <Icon className="h-3 w-3" strokeWidth={1.75} />
      <span>{meta.label}</span>
    </Badge>
  );
}

const PRIORITY_META: Record<IssuePriority, { label: string; tone: BadgeTone }> = {
  LOW: { label: "Low", tone: "neutral" },
  MEDIUM: { label: "Medium", tone: "warning" },
  HIGH: { label: "High", tone: "danger" },
  URGENT: { label: "Urgent", tone: "danger" },
};

export function PriorityBadge({ priority }: { priority: IssuePriority }) {
  const meta = PRIORITY_META[priority];

  return (
    <Badge tone={meta.tone}>
      {priority === "URGENT" || priority === "HIGH" ? (
        <AlertCircle className="h-2.5 w-2.5" strokeWidth={2} />
      ) : null}
      <span>{meta.label}</span>
    </Badge>
  );
}
