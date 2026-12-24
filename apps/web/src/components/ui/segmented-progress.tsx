export function SegmentedProgress({
  total,
  filled,
  tone = "violet",
}: {
  total: number;
  filled: number;
  tone?: "light" | "violet" | undefined;
}) {
  const safeTotal = Math.max(1, total);
  const safeFilled = Math.max(0, Math.min(safeTotal, filled));

  return (
    <div className="flex w-full items-center gap-1.5" aria-label={`${safeFilled} of ${safeTotal}`}>
      {Array.from({ length: safeTotal }).map((_, idx) => {
        const isFilled = idx < safeFilled;
        const barClass =
          tone === "light"
            ? isFilled
              ? "bg-white"
              : "bg-white/20"
            : isFilled
              ? "bg-accent-primary"
              : "bg-mutedbg";

        return (
          <span key={idx} className={`h-4 flex-1 rounded-[4px] transition-colors ${barClass}`} />
        );
      })}
    </div>
  );
}
