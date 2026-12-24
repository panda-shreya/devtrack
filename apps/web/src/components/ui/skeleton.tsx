export function Skeleton({ className = "" }: { className?: string | undefined }) {
  return <div className={`animate-pulse rounded-inner bg-elevated ${className}`} />;
}

export function CardSkeleton() {
  return (
    <div className="space-y-3 rounded-card border border-border-subtle bg-surface p-5">
      <div className="flex items-center justify-between">
        <Skeleton className="h-3.5 w-24" />
        <Skeleton className="h-8 w-8 rounded-full" />
      </div>
      <Skeleton className="h-8 w-1/2" />
      <Skeleton className="h-3 w-full" />
      <div className="flex items-center justify-between pt-2">
        <Skeleton className="h-5 w-16 rounded-full" />
        <Skeleton className="h-4 w-12" />
      </div>
    </div>
  );
}
