import { Lightbulb } from "lucide-react";
import { SegmentedProgress } from "@/components/ui/segmented-progress";
import type { InsightHighlightData } from "../types";

export function InsightHighlightCard({ data }: { data: InsightHighlightData }) {
  return (
    <div className="relative flex h-full flex-col justify-between overflow-hidden rounded-card border border-white/20 bg-gradient-to-br from-[#9d8cff] via-[#8b7cf6] to-[#6a4ff0] p-5 text-white">
      {/* Subtle decorative sparkle dots matching reference */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute right-8 top-6 h-1 w-1 rounded-full bg-white/60"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute right-14 top-10 h-1.5 w-1.5 rounded-full bg-white/35"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute right-5 top-14 h-1 w-1 rounded-full bg-white/45"
      />

      <div className="space-y-4">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-black/20 px-3 py-1 text-xs font-medium text-white">
          <Lightbulb className="h-3.5 w-3.5" strokeWidth={1.75} />
          <span>Insights</span>
        </span>

        <p className="text-[22px] font-normal leading-snug tracking-tight text-white">
          {data.prefix}
          <span className="mx-0.5 inline-block rounded-full border-2 border-white/80 px-2 py-0.5 leading-none">
            {data.highlight}
          </span>
          {data.suffix}
        </p>
      </div>

      <div className="mt-6">
        <SegmentedProgress total={data.progressTotal} filled={data.progressFilled} tone="light" />
      </div>
    </div>
  );
}
