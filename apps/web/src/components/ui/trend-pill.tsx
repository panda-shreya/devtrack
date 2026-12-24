import { Minus, Triangle } from "lucide-react";

export function TrendPill({
  value,
  positiveIsGood = true,
}: {
  value: number;
  positiveIsGood?: boolean | undefined;
}) {
  if (value === 0) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-elevated px-2.5 py-0.5 text-[11px] font-semibold text-txt-secondary">
        <Minus className="h-2.5 w-2.5" strokeWidth={2.5} />
        <span>0%</span>
      </span>
    );
  }

  const isPositiveNumber = value > 0;
  const isGood = positiveIsGood ? isPositiveNumber : !isPositiveNumber;
  const formatted = `${isPositiveNumber ? "+" : ""}${value}%`;

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold leading-none ${
        isGood ? "bg-success-pill text-success-fg" : "bg-danger text-white"
      }`}
    >
      <Triangle
        className={`h-2 w-2 fill-current ${isPositiveNumber ? "" : "rotate-180"}`}
        strokeWidth={1.5}
      />
      <span>{formatted}</span>
    </span>
  );
}
