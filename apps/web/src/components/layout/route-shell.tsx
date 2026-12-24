import type { LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

interface RouteShellProps {
  title: string;
  routePath: string;
  description: string;
  plannedDay: string;
  icon: LucideIcon;
}

export function RouteShell({
  title,
  routePath,
  description,
  plannedDay,
  icon: Icon,
}: RouteShellProps) {
  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <h1 className="text-[26px] font-medium tracking-tight text-txt-primary">{title}</h1>
            <Badge tone="neutral" className="font-mono">
              {routePath}
            </Badge>
          </div>
          <p className="text-xs text-txt-muted">{description}</p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-full border border-border-strong bg-elevated text-accent-primary">
              <Icon className="h-4 w-4" strokeWidth={1.75} />
            </span>
            <div className="space-y-0.5">
              <CardTitle>{title} Module</CardTitle>
              <CardDescription>
                Full database-backed implementation ships in{" "}
                <span className="font-medium text-accent-hover">{plannedDay}</span>.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <p className="text-xs text-txt-secondary">
            Visit <span className="font-medium text-txt-primary">Settings</span> to inspect all
            reusable design tokens, radial gauges, trend pills, and theme parity.
          </p>
        </CardContent>
      </Card>
    </section>
  );
}
