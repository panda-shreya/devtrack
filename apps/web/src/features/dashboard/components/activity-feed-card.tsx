import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { ActivityItem } from "../types";

export function ActivityFeedCard({ items }: { items: readonly ActivityItem[] }) {
  return (
    <Card className="flex h-full flex-col">
      <CardHeader className="items-center pb-3">
        <div className="space-y-0.5">
          <CardTitle>Activity Ledger</CardTitle>
          <CardDescription>Recent state transitions across active repositories</CardDescription>
        </div>
        <Badge tone="neutral" className="font-mono text-[10px]">
          Latest {items.length}
        </Badge>
      </CardHeader>

      <CardContent className="flex-1 space-y-2">
        {items.length === 0 ? (
          <p className="py-6 text-center text-xs text-txt-muted">
            No activity recorded in this workspace yet.
          </p>
        ) : (
          items.map((entry) => (
            <div
              key={entry.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-inner border border-border-subtle bg-elevated/40 px-3.5 py-2.5 transition-colors hover:bg-elevated"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <Avatar name={entry.actorName} size="sm" />
                <p className="truncate text-xs text-txt-secondary">
                  <span className="font-medium text-txt-primary">{entry.actorName}</span>{" "}
                  {entry.action}{" "}
                  <span className="ml-1 rounded-full border border-border-subtle bg-surface px-2 py-0.5 font-mono text-[10px] text-txt-primary">
                    {entry.targetKey}
                  </span>
                </p>
              </div>
              <span className="shrink-0 font-mono text-[11px] tabular-nums text-txt-muted">
                {entry.timestamp}
              </span>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}
