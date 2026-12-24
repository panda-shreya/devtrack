"use client";

import { useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { AnalyticsRange, DoraTrendBucketDto } from "@/lib/types";

export function DoraTrendsChart({
  trends,
  range,
}: {
  trends: readonly DoraTrendBucketDto[];
  range: AnalyticsRange;
}) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  return (
    <Card className="flex h-full flex-col">
      <CardHeader className="pb-2">
        <div className="space-y-0.5">
          <CardTitle>Deployment Cadence & Stability</CardTitle>
          <CardDescription>
            Succeeded vs failed/rolled-back deployment events over {range}
          </CardDescription>
        </div>

        <div className="flex items-center gap-3 text-[11px] text-txt-secondary">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-status-done" />
            Succeeded
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-danger" />
            Failed / Rolled back
          </span>
        </div>
      </CardHeader>

      <CardContent className="flex-1 pt-2">
        <div className="h-60 w-full">
          {!mounted ? (
            <Skeleton className="h-full w-full" />
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={[...trends]} margin={{ top: 12, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid
                  stroke="var(--border-subtle)"
                  strokeDasharray="2 4"
                  vertical={false}
                />
                <XAxis
                  dataKey="period"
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
                  dataKey="succeeded"
                  name="Succeeded"
                  stackId="deploy"
                  fill="var(--status-done)"
                />
                <Bar
                  dataKey="failed"
                  name="Failed / Rolled back"
                  stackId="deploy"
                  fill="var(--danger)"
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
