"use client";

import { useEffect, useState } from "react";
import { Area, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { VelocityPoint } from "../types";

interface VelocityTooltipProps {
  active?: boolean | undefined;
  payload?: ReadonlyArray<{ value?: unknown; name?: unknown }> | undefined;
  label?: string | number | undefined;
}

function VelocityTooltip({ active, payload, label }: VelocityTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;

  const completedItem = payload.find((entry) => entry.name === "Completed") ?? payload[0];
  const rawValue = completedItem?.value;
  const formattedValue =
    typeof rawValue === "number" || typeof rawValue === "string" ? String(rawValue) : "0";

  return (
    <div className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-black shadow-drag">
      {label ? <span className="mr-1.5 font-normal text-neutral-500">{String(label)}</span> : null}
      <span className="tabular-nums">{formattedValue} closed</span>
    </div>
  );
}

export function VelocityChartCard({ data }: { data: readonly VelocityPoint[] }) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  return (
    <Card className="flex h-full flex-col">
      <CardHeader className="pb-2">
        <CardTitle>Delivery Velocity</CardTitle>

        <div className="flex items-center gap-4 text-[11px] text-txt-secondary">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#e9e5ff]" />
            Completed
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-0.5 w-3 border-t border-dashed border-[#a594ff]" />
            Opened
          </span>
        </div>
      </CardHeader>

      <CardContent className="flex-1 pt-2">
        <div className="h-72 w-full">
          {!mounted ? (
            <Skeleton className="h-full w-full" />
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={[...data]} margin={{ top: 20, right: 12, left: -18, bottom: 0 }}>
                <defs>
                  <pattern id="velocityDots" width={9} height={9} patternUnits="userSpaceOnUse">
                    <rect
                      x={1}
                      y={1}
                      width={7}
                      height={7}
                      rx={1.5}
                      fill="rgba(139, 124, 246, 0.16)"
                    />
                  </pattern>
                  <linearGradient id="cursorGlow" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#ffffff" stopOpacity={0.34} />
                    <stop offset="100%" stopColor="#ffffff" stopOpacity={0} />
                  </linearGradient>
                </defs>

                <XAxis
                  dataKey="period"
                  tick={{ fill: "var(--text-muted)", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  dy={8}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: "var(--text-muted)", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ stroke: "url(#cursorGlow)", strokeWidth: 28, strokeLinecap: "round" }}
                  content={(props) => (
                    <VelocityTooltip
                      active={props.active}
                      payload={props.payload}
                      label={props.label}
                    />
                  )}
                />
                <Area
                  type="monotone"
                  dataKey="completed"
                  name="Completed"
                  stroke="#e9e5ff"
                  strokeWidth={2.5}
                  fill="url(#velocityDots)"
                  dot={false}
                  isAnimationActive={false}
                  activeDot={{ r: 4, fill: "#ffffff", stroke: "#8b7cf6", strokeWidth: 2 }}
                  style={{ filter: "drop-shadow(0 0 6px rgba(167, 139, 250, 0.75))" }}
                />
                <Line
                  type="monotone"
                  dataKey="opened"
                  name="Opened"
                  stroke="rgba(165, 148, 255, 0.55)"
                  strokeWidth={1.75}
                  strokeDasharray="4 4"
                  dot={false}
                  isAnimationActive={false}
                  activeDot={{ r: 3.5, fill: "#a594ff", strokeWidth: 0 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
