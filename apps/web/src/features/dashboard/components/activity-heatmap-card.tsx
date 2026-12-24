import { Sparkles } from "lucide-react";
import { AiCallout } from "@/components/ui/ai-callout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { ActivityHeatmapData, HeatmapLevel, TimeSplitItem } from "../types";

const CELL_STYLES: Record<HeatmapLevel, string> = {
  0: "bg-hatch",
  1: "bg-[#3b3566]",
  2: "bg-[#5b4fc4]",
  3: "bg-[#8b7cf6]",
};

const LEVEL_TITLES: Record<HeatmapLevel, string> = {
  0: "<5 updates",
  1: "5–10 updates",
  2: ">10 updates",
  3: ">20 updates",
};

const SPLIT_BAR_COLORS: Record<TimeSplitItem["tone"], string> = {
  violet: "bg-accent-primary",
  green: "bg-success-pill",
  gray: "bg-mutedbg",
};

export function ActivityHeatmapCard({
  heatmap,
  timeSplit,
  forecast,
}: {
  heatmap: ActivityHeatmapData;
  timeSplit: readonly TimeSplitItem[];
  forecast: string;
}) {
  return (
    <Card className="flex h-full flex-col justify-between">
      <CardHeader className="pb-2">
        <div className="w-full space-y-2.5">
          <CardTitle>Team Activity Heatmap</CardTitle>
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-txt-secondary">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-[3px] bg-hatch border border-border-strong" />
              &lt;5 updates
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-[3px] bg-[#5b4fc4]" />
              &gt;10 updates
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-[3px] bg-[#8b7cf6]" />
              &gt;20 updates
            </span>
          </div>
        </div>
      </CardHeader>

      <CardContent className="flex flex-1 flex-col justify-between space-y-4 pt-2">
        {/* 7x7 Heatmap Matrix */}
        <div className="space-y-1.5">
          {heatmap.slots.map((slot, rowIdx) => {
            const row = heatmap.levels[rowIdx] ?? [];
            return (
              <div key={slot} className="grid grid-cols-[28px_repeat(7,1fr)] items-center gap-1.5">
                <span className="font-mono text-[10px] text-txt-muted">{slot}</span>
                {heatmap.days.map((day, colIdx) => {
                  const level: HeatmapLevel = row[colIdx] ?? 0;
                  return (
                    <div
                      key={`${slot}-${day}`}
                      title={`${day} ${slot}: ${LEVEL_TITLES[level]}`}
                      className={`h-7 rounded-[6px] transition-transform hover:scale-[1.03] ${CELL_STYLES[level]}`}
                    />
                  );
                })}
              </div>
            );
          })}

          <div className="grid grid-cols-[28px_repeat(7,1fr)] items-center gap-1.5 pt-1">
            <span />
            {heatmap.days.map((day) => (
              <span key={day} className="text-center text-[10px] text-txt-muted">
                {day}
              </span>
            ))}
          </div>
        </div>

        {/* Time Split Progress + Labels */}
        <div className="space-y-3">
          <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-mutedbg">
            {timeSplit.map((segment) => (
              <div
                key={segment.label}
                className={`h-full ${SPLIT_BAR_COLORS[segment.tone]}`}
                style={{ width: `${segment.pct}%` }}
              />
            ))}
          </div>

          <div className="grid grid-cols-3 gap-2">
            {timeSplit.map((segment) => (
              <div key={segment.label}>
                <div className="text-[18px] font-normal tracking-tight tabular-nums text-txt-primary">
                  {segment.pct}%
                </div>
                <div className="text-[11px] text-txt-muted">{segment.label}</div>
              </div>
            ))}
          </div>
        </div>

        <AiCallout icon={Sparkles} lead="AI forecast:">
          {forecast}
        </AiCallout>
      </CardContent>
    </Card>
  );
}
