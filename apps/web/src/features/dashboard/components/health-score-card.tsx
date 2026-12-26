import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { IconCircleLink } from "@/components/ui/icon-circle-button";
import { RadialGauge } from "@/components/ui/radial-gauge";

export function HealthScoreCard({ score, href = "/analytics" }: { score: number; href?: string }) {
  return (
    <Card className="flex h-full flex-col justify-between">
      <CardHeader className="items-center pb-0">
        <CardTitle>Delivery Health Score</CardTitle>
        <IconCircleLink href={href} label="View analytics details" />
      </CardHeader>

      <CardContent className="flex flex-1 flex-col items-center justify-center pt-1">
        <div className="relative flex w-full items-center justify-center">
          <RadialGauge value={score} />
          <div className="pointer-events-none absolute bottom-2 flex flex-col items-center text-center">
            <span className="text-[40px] font-normal leading-none tracking-tight tabular-nums text-txt-primary">
              {score}%
            </span>
            <span className="mt-1.5 text-xs text-txt-muted">Average score</span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
