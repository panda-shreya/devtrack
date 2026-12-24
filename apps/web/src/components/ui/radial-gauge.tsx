const VIOLET_GRADIENT_STOPS = ["#4b3f9e", "#5b4fc4", "#7b61ff", "#8b7cf6", "#a594ff"] as const;

export function RadialGauge({
  value,
  segments = 26,
}: {
  value: number;
  segments?: number | undefined;
}) {
  const clamped = Math.max(0, Math.min(100, value));
  const filledCount = Math.round((clamped / 100) * segments);
  const cx = 150;
  const cy = 138;
  const radius = 104;
  const startDeg = -200;
  const endDeg = 20;
  const stepDeg = (endDeg - startDeg) / Math.max(1, segments - 1);

  return (
    <svg
      viewBox="0 0 300 186"
      className="h-auto w-full max-w-[295px]"
      role="img"
      aria-label={`Score gauge ${clamped}%`}
    >
      {Array.from({ length: segments }).map((_, index) => {
        const angleDeg = startDeg + index * stepDeg;
        const angleRad = (angleDeg * Math.PI) / 180;
        const x = cx + radius * Math.cos(angleRad);
        const y = cy + radius * Math.sin(angleRad);
        const rotation = angleDeg + 90;
        const isFilled = index < filledCount;

        let fillColor = "var(--bg-muted)";
        if (isFilled) {
          const stopIdx = Math.min(
            VIOLET_GRADIENT_STOPS.length - 1,
            Math.floor((index / Math.max(1, filledCount)) * VIOLET_GRADIENT_STOPS.length),
          );
          fillColor = VIOLET_GRADIENT_STOPS[stopIdx] ?? "#8b7cf6";
        }

        return (
          <rect
            key={index}
            x={x - 5}
            y={y - 17}
            width={10}
            height={34}
            rx={4.5}
            fill={fillColor}
            transform={`rotate(${rotation} ${x} ${y})`}
          />
        );
      })}
    </svg>
  );
}
