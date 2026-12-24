"use client";

import { useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { WorkspaceAnalyticsReportDto } from "@/lib/types";

export function WeeklyActivityCard({
  weeklyActivity,
}: {
  weeklyActivity: WorkspaceAnalyticsReportDto["weeklyActivity"];
}) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  return (
    <Card className="flex h-full flex-col">
      <CardHeader className="pb-2">
        <div className="space-y-0.5">
          <CardTitle>7-Day Engineering Activity</CardTitle>
          <CardDescription>
            {weeklyActivity.totalEvents7d} logged events · {weeklyActivity.issuesCreated7d} created
            · {weeklyActivity.statusChanges7d} transitions · {weeklyActivity.commentsAdded7d}{" "}
            comments
          </CardDescription>
        </div>

        <div className="flex items-center gap-3 text-[11px] text-txt-secondary">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-accent-primary" />
            Created
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-status-done" />
            Status
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-status-review" />
            Comments
          </span>
        </div>
      </CardHeader>

      <CardContent className="flex-1 pt-2">
        <div className="h-56 w-full">
          {!mounted ? (
            <Skeleton className="h-full w-full" />
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={weeklyActivity.byDay}
                margin={{ top: 10, right: 8, left: -20, bottom: 0 }}
              >
                <CartesianGrid
                  stroke="var(--border-subtle)"
                  strokeDasharray="2 4"
                  vertical={false}
                />
                <XAxis
                  dataKey="dayName"
                  tick={{ fill: "var(--text-muted)", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: "var(--text-muted)", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: "var(--bg-elevated)", opacity: 0.45 }}
                  contentStyle={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-strong)",
                    borderRadius: "12px",
                    fontSize: "12px",
                    color: "var(--text-primary)",
                  }}
                />
                <Bar
                  dataKey="issuesCreated"
                  name="Issues Created"
                  stackId="act"
                  fill="var(--accent-primary)"
                />
                <Bar
                  dataKey="statusChanges"
                  name="Status Changes"
                  stackId="act"
                  fill="var(--status-done)"
                />
                <Bar
                  dataKey="commentsAdded"
                  name="Comments"
                  stackId="act"
                  fill="var(--status-review)"
                />
                <Bar
                  dataKey="otherEvents"
                  name="Other Events"
                  stackId="act"
                  fill="#52525b"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
