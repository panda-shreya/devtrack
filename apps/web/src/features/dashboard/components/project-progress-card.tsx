import { AlertTriangle, Check, CircleDot } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { IconCircleLink } from "@/components/ui/icon-circle-button";
import type { ProjectProgressItem } from "../types";

const HEALTH_META: Record<
  ProjectProgressItem["health"],
  { label: string; colorClass: string; barClass: string; icon: typeof Check }
> = {
  ON_TRACK: {
    label: "On track",
    colorClass: "text-status-done",
    barClass: "bg-status-done",
    icon: CircleDot,
  },
  AT_RISK: {
    label: "At risk",
    colorClass: "text-status-review",
    barClass: "bg-status-review",
    icon: AlertTriangle,
  },
  COMPLETED: {
    label: "Completed",
    colorClass: "text-accent-hover",
    barClass: "bg-accent-primary",
    icon: Check,
  },
};

export function ProjectProgressCard({
  projects,
  href = "/projects",
}: {
  projects: readonly ProjectProgressItem[];
  href?: string;
}) {
  return (
    <Card className="flex h-full flex-col">
      <CardHeader className="items-center pb-3">
        <div className="space-y-0.5">
          <CardTitle>Project Portfolio</CardTitle>
          <CardDescription>Milestone completion and target deadlines</CardDescription>
        </div>
        <IconCircleLink href={href} label="Open Kanban board" />
      </CardHeader>

      <CardContent className="flex-1 overflow-x-auto px-0 pb-2">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-border-subtle text-[11px] font-medium text-txt-muted">
              <th className="py-2.5 pl-5 pr-3">Project</th>
              <th className="px-3 py-2.5">Lead</th>
              <th className="px-3 py-2.5">Health</th>
              <th className="px-3 py-2.5">Progress</th>
              <th className="py-2.5 pl-3 pr-5 text-right">Target</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-subtle">
            {projects.map((project) => {
              const pct =
                project.totalCount > 0
                  ? Math.round((project.completedCount / project.totalCount) * 100)
                  : 0;
              const health = HEALTH_META[project.health];
              const HealthIcon = health.icon;

              return (
                <tr key={project.id} className="transition-colors hover:bg-elevated/50">
                  <td className="py-3 pl-5 pr-3">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[10px] text-txt-muted">{project.key}</span>
                      <span className="font-medium text-txt-primary">{project.name}</span>
                    </div>
                  </td>

                  <td className="px-3 py-3">
                    <div className="flex items-center gap-2">
                      <Avatar name={project.leadName} size="sm" />
                      <span className="hidden text-txt-secondary sm:inline">
                        {project.leadName}
                      </span>
                    </div>
                  </td>

                  <td className="px-3 py-3">
                    <span
                      className={`inline-flex items-center gap-1.5 text-[11px] ${health.colorClass}`}
                    >
                      <HealthIcon className="h-3 w-3" strokeWidth={2} />
                      <span>{health.label}</span>
                    </span>
                  </td>

                  <td className="px-3 py-3">
                    <div className="flex items-center gap-2.5">
                      <div className="h-1.5 w-20 overflow-hidden rounded-full bg-mutedbg">
                        <div
                          className={`h-full rounded-full ${health.barClass}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="font-medium tabular-nums text-txt-secondary">{pct}%</span>
                    </div>
                  </td>

                  <td className="py-3 pl-3 pr-5 text-right font-mono text-[11px] text-txt-muted">
                    {project.deadline}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}
