import { AlertTriangle } from "lucide-react";
import { AiCallout } from "@/components/ui/ai-callout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { DeliveryHealthData } from "../types";

const TOTAL_BARS = 10;

function EqualizerColumn({
  value,
  label,
  tone,
}: {
  value: number;
  label: string;
  tone: "green" | "danger";
}) {
  const filledCount = Math.max(0, Math.min(TOTAL_BARS, Math.round(value / 10)));

  return (
    <div className="space-y-3">
      <div>
        <div className="text-[32px] font-normal leading-none tracking-tight tabular-nums text-txt-primary">
          {value}
        </div>
        <div className="mt-1 text-xs text-txt-secondary">{label}</div>
      </div>

      {/* Stacked bars filled from the bottom upward */}
      <div className="flex flex-col gap-1.5" aria-label={`${label}: ${value} out of 100`}>
        {Array.from({ length: TOTAL_BARS }).map((_, idx) => {
          const fromBottomIndex = TOTAL_BARS - 1 - idx;
          const isFilled = fromBottomIndex < filledCount;
          const colorClass = isFilled
            ? tone === "green"
              ? "bg-success-pill"
              : "bg-danger"
            : "bg-mutedbg";

          return <span key={idx} className={`h-2 w-full rounded-full ${colorClass}`} />;
        })}
      </div>
    </div>
  );
}

export function DeliveryHealthCard({ data }: { data: DeliveryHealthData }) {
  return (
    <Card className="flex h-full flex-col justify-between">
      <CardHeader>
        <CardTitle>AI Delivery Health</CardTitle>
      </CardHeader>

      <CardContent className="flex flex-1 flex-col justify-between space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <EqualizerColumn value={data.throughputPct} label="Throughput" tone="green" />
          <EqualizerColumn value={data.riskIndex} label="Risk index" tone="danger" />
        </div>

        <AiCallout icon={AlertTriangle} lead="Warning:">
          {data.warning}
        </AiCallout>
      </CardContent>
    </Card>
  );
}
