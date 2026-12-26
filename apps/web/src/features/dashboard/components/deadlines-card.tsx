import { AlertCircle, Clock } from "lucide-react";
import Link from "next/link";
import { Avatar } from "@/components/ui/avatar";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { IconCircleLink } from "@/components/ui/icon-circle-button";
import type { DeadlineItem } from "../types";

export function DeadlinesCard({
  items,
  href = "/issues",
}: {
  items: readonly DeadlineItem[];
  href?: string;
}) {
  return (
    <Card className="flex h-full flex-col">
      <CardHeader className="items-center pb-3">
        <div className="space-y-0.5">
          <CardTitle>Attention Queue</CardTitle>
          <CardDescription>Overdue and near-term deadlines</CardDescription>
        </div>
        <IconCircleLink href={href} label="View all issues" />
      </CardHeader>

      <CardContent className="flex-1 space-y-2">
        {items.map((item) => (
          <Link
            key={item.id}
            href={href}
            className="group flex items-center justify-between gap-3 rounded-inner border border-border-subtle bg-elevated/60 px-3.5 py-2.5 transition-colors hover:border-border-strong hover:bg-elevated"
          >
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2">
                <span className="font-mono text-[11px] text-txt-muted">{item.key}</span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                    item.isOverdue
                      ? "bg-danger-bg text-danger"
                      : "bg-[var(--status-review-bg)] text-status-review"
                  }`}
                >
                  {item.isOverdue ? (
                    <AlertCircle className="h-2.5 w-2.5" />
                  ) : (
                    <Clock className="h-2.5 w-2.5" />
                  )}
                  {item.dueLabel}
                </span>
              </div>
              <p className="line-clamp-1 text-xs font-medium text-txt-primary group-hover:text-accent-hover">
                {item.title}
              </p>
            </div>

            <div className="shrink-0">
              <Avatar name={item.assigneeName} size="sm" />
            </div>
          </Link>
        ))}
      </CardContent>
    </Card>
  );
}
