"use client";

import { useEffect, useState } from "react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { AnalyticsCompletionTrendPointDto, AnalyticsRange } from "@/lib/types";

export function CompletionTrendsCard({
  data,
  range,
}: {
  data: readonly AnalyticsCompletionTrendPointDto[];
  range: AnalyticsRange;
}) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const totalCreated = data.reduce((sum, point) => sum + point.created, 0);
  const totalCompleted = data.reduce((sum, point) => sum + point.completed, 0);
  const netDelta = totalCompleted - totalCreated;

  return (
    <Card className="flex h-full flex-col">
      <CardHeader className="pb-2">
        <div className="space-y-0.5">
          <CardTitle>Issue Completion Trends</CardTitle>
          <CardDescription>
            Created vs completed issues over {range} ({totalCreated} created, {totalCompleted}{" "}
            completed,{" "}
            <span
              className={
                netDelta >= 0 ? "font-medium text-status-done" : "font-medium text-status-urgent"
              }
            >
              {netDelta >= 0 ? `+${netDelta}` : netDelta} net burn
            </span>
            )
          </CardDescription>
        </div>

        <div className="flex items-center gap-4 text-[11px] text-txt-secondary">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#e9e5ff]" />
            Completed
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-0.5 w-3 border-t border-dashed border-[#a594ff]" />
            Created
          </span>
        </div>
      </CardHeader>

      <CardContent className="flex-1 pt-2">
        <div className="h-64 w-full">
          {!mounted ? (
            <Skeleton className="h-full w-full" />
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={[...data]} margin={{ top: 14, right: 12, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="analyticsCompletedFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#8b7cf6" stopOpacity={0.28} />
                    <stop offset="100%" stopColor="#8b7cf6" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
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
                  dy={6}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: "var(--text-muted)", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-strong)",
                    borderRadius: "12px",
                    fontSize: "12px",
                    color: "var(--text-primary)",
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="completed"
                  name="Completed"
                  stroke="#e9e5ff"
                  strokeWidth={2.25}
                  fill="url(#analyticsCompletedFill)"
                  dot={{ r: 3, fill: "#e9e5ff", strokeWidth: 0 }}
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="created"
                  name="Created"
                  stroke="#a594ff"
                  strokeWidth={1.75}
                  strokeDasharray="4 4"
                  dot={{ r: 2.5, fill: "#a594ff", strokeWidth: 0 }}
                  isAnimationActive={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
