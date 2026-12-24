import type { LucideIcon } from "lucide-react";
import { Card } from "@/components/ui/card";
import { IconCircleLink } from "@/components/ui/icon-circle-button";
import { TrendPill } from "@/components/ui/trend-pill";

export function KpiCard({
  icon: Icon,
  label,
  value,
  delta,
  positiveIsGood = true,
  href,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  delta: number;
  positiveIsGood?: boolean | undefined;
  href: string;
}) {
  return (
    <Card className="flex flex-col justify-between p-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-[13px] text-txt-secondary">
          <Icon className="h-4 w-4 text-txt-muted" strokeWidth={1.75} />
          <span>{label}</span>
        </div>
        <IconCircleLink href={href} label={`Inspect ${label}`} />
      </div>

      <div className="mt-5 flex items-center gap-3">
        <span className="text-[40px] font-normal leading-none tracking-tight tabular-nums text-txt-primary">
          {value}
        </span>
        <TrendPill value={delta} positiveIsGood={positiveIsGood} />
      </div>
    </Card>
  );
}
