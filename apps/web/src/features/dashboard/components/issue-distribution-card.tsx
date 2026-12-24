"use client";

import { Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { AiCallout } from "@/components/ui/ai-callout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SegmentedTabs, type SegmentedTabItem } from "@/components/ui/segmented-tabs";
import { Skeleton } from "@/components/ui/skeleton";
import type { IssueDistributionData } from "../types";

type DistributionMode = "status" | "priority";

const MODE_TABS: readonly SegmentedTabItem<DistributionMode>[] = [
  { value: "status", label: "Status" },
  { value: "priority", label: "Priority" },
];

const SLICE_FILLS = ["#8b7cf6", "#a594ff", "#5b4fc4", "url(#distHatch)"] as const;
const LEGEND_DOTS = [
  "bg-[#8b7cf6]",
  "bg-[#a594ff]",
  "bg-[#5b4fc4]",
  "bg-hatch border border-border-strong",
] as const;

export function IssueDistributionCard({ data }: { data: IssueDistributionData }) {
  const [mode, setMode] = useState<DistributionMode>("status");
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const slices = mode === "status" ? data.byStatus : data.byPriority;
  const total = slices.reduce((sum, slice) => sum + slice.count, 0);

  return (
    <Card className="flex h-full flex-col justify-between">
      <CardHeader className="items-center pb-2">
        <CardTitle>Issue Distribution</CardTitle>

        <SegmentedTabs
          items={MODE_TABS}
          value={mode}
          onChange={setMode}
          ariaLabel="Group distribution by"
        />
      </CardHeader>

      <CardContent className="flex flex-1 flex-col justify-between space-y-4 pt-2">
        <div className="grid items-center gap-4 sm:grid-cols-12">
          {/* Closed 360° Donut Chart */}
          <div className="relative flex h-48 items-center justify-center sm:col-span-6">
            {!mounted ? (
              <Skeleton className="h-44 w-44 rounded-full" />
            ) : (
              <>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <defs>
                      <pattern
                        id="distHatch"
                        width={8}
                        height={8}
                        patternUnits="userSpaceOnUse"
                        patternTransform="rotate(45)"
                      >
                        <rect width={8} height={8} fill="#1a1a1a" />
                        <line x1={0} y1={0} x2={0} y2={8} stroke="#363636" strokeWidth={2} />
                      </pattern>
                    </defs>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-strong)",
                        borderRadius: "12px",
                        fontSize: "12px",
                        color: "var(--text-primary)",
                      }}
                    />
                    <Pie
                      data={[...slices]}
                      dataKey="count"
                      nameKey="label"
                      startAngle={90}
                      endAngle={-270}
                      innerRadius={62}
                      outerRadius={88}
                      paddingAngle={2}
                      stroke="none"
                      isAnimationActive={false}
                    >
                      {slices.map((slice, idx) => (
                        <Cell
                          key={slice.label}
                          fill={SLICE_FILLS[idx % SLICE_FILLS.length] ?? "#8b7cf6"}
                        />
                      ))}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-[30px] font-normal leading-none tracking-tight tabular-nums text-txt-primary">
                    {total}
                  </span>
                  <span className="mt-1 text-[11px] text-txt-muted">Total</span>
                </div>
              </>
            )}
          </div>

          {/* Dotted Leader Legend */}
          <ul className="space-y-2.5 sm:col-span-6">
            {slices.map((slice, idx) => {
              const pct = total > 0 ? Math.round((slice.count / total) * 100) : 0;
              const dotClass = LEGEND_DOTS[idx % LEGEND_DOTS.length] ?? "bg-[#8b7cf6]";

              return (
                <li key={slice.label} className="flex items-center text-xs">
                  <span className={`mr-2 h-2 w-2 shrink-0 rounded-full ${dotClass}`} />
                  <span className="shrink-0 text-txt-secondary">{slice.label}</span>
                  <span className="mx-2 flex-1 border-b border-dotted border-border-strong" />
                  <span className="shrink-0 font-medium tabular-nums text-txt-primary">{pct}%</span>
                </li>
              );
            })}
          </ul>
        </div>

        <AiCallout icon={Sparkles} lead="AI note:">
          {data.note}
        </AiCallout>
      </CardContent>
    </Card>
  );
}
