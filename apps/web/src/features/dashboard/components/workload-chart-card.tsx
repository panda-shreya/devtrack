"use client";

import { useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { WorkloadPoint } from "../types";

export function WorkloadChartCard({ data }: { data: readonly WorkloadPoint[] }) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  return (
    <Card className="flex h-full flex-col">
      <CardHeader className="pb-2">
        <div className="space-y-0.5">
          <CardTitle>Team Allocation</CardTitle>
          <CardDescription>Active vs completed load per engineer</CardDescription>
        </div>
        <div className="flex items-center gap-3 text-[11px] text-txt-secondary">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-status-progress" />
            In Progress
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-status-review" />
            Review
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-status-done" />
            Done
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
                data={[...data]}
                layout="vertical"
                barSize={14}
                margin={{ top: 4, right: 12, left: 4, bottom: 0 }}
              >
                <CartesianGrid
                  stroke="var(--border-subtle)"
                  strokeDasharray="2 4"
                  horizontal={false}
                />
                <XAxis
                  type="number"
                  allowDecimals={false}
                  tick={{ fill: "var(--text-muted)", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="engineer"
                  width={78}
                  tick={{ fill: "var(--text-secondary)", fontSize: 11 }}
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
                  dataKey="inProgress"
                  name="In Progress"
                  stackId="work"
                  fill="var(--status-progress)"
                />
                <Bar
                  dataKey="inReview"
                  name="In Review"
                  stackId="work"
                  fill="var(--status-review)"
                />
                <Bar
                  dataKey="completed"
                  name="Completed"
                  stackId="work"
                  fill="var(--status-done)"
                  radius={[0, 6, 6, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
