"use client";

import { AlertTriangle, ExternalLink } from "lucide-react";
import Link from "next/link";
import { Badge, StatusBadge } from "@/components/ui/badge";
import type { FindDuplicatesResponseDto } from "@/lib/types";

export const DUPLICATE_THRESHOLD_OPTIONS = [
  { value: 0.55, label: "55% (Broad)" },
  { value: 0.72, label: "72% (Balanced)" },
  { value: 0.85, label: "85% (Strict)" },
] as const;

export function DuplicateMatchesPanel({
  result,
  isLoading,
  errorMessage,
  onNavigateIssue,
}: {
  result: FindDuplicatesResponseDto | null;
  isLoading: boolean;
  errorMessage?: string | undefined;
  onNavigateIssue?: (() => void) | undefined;
}) {
  if (errorMessage) {
    return (
      <div className="rounded-xl border border-danger-border bg-danger-bg px-3 py-2 text-xs text-danger">
        {errorMessage}
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="rounded-xl border border-border-subtle bg-sidebar/60 px-3 py-2.5 text-xs text-txt-muted">
        Generating semantic vector &amp; scanning workspace pgvector index...
      </div>
    );
  }

  if (!result) {
    return null;
  }

  if (result.matches.length === 0) {
    return (
      <div className="rounded-xl border border-border-subtle bg-sidebar/60 px-3 py-2.5 text-xs text-txt-secondary">
        No similar issues found above {Math.round(result.threshold * 100)}% similarity across{" "}
        {result.scannedCount} active issue(s).
      </div>
    );
  }

  return (
    <div className="space-y-2 rounded-xl border border-border-subtle bg-sidebar/80 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-txt-muted">
        <span className="flex items-center gap-1.5 font-medium text-warning">
          <AlertTriangle className="h-3.5 w-3.5" />
          {result.matches.length} potential duplicate(s) above {Math.round(result.threshold * 100)}%
        </span>
        <span className="font-mono text-[10px]">
          {result.scannedCount} scanned &middot; {result.embeddingModel}
        </span>
      </div>

      <ul className="space-y-2">
        {result.matches.map((match) => (
          <li
            key={match.issueId}
            className="rounded-lg border border-border-subtle bg-surface p-2.5 text-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <Link
                  href={`/issues/${match.key}`}
                  {...(onNavigateIssue ? { onClick: onNavigateIssue } : {})}
                  className="inline-flex items-center gap-1 font-mono text-[11px] font-medium text-accent-hover hover:underline"
                >
                  {match.key}
                  <ExternalLink className="h-2.5 w-2.5" />
                </Link>
                <span className="truncate font-medium text-txt-primary">{match.title}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Badge
                  tone={
                    match.recommendedAction === "REVIEW_POSSIBLE_DUPLICATE" ? "warning" : "accent"
                  }
                  className="text-[10px]"
                >
                  {Math.round(match.similarityScore * 100)}% match
                </Badge>
                <StatusBadge status={match.status} />
              </div>
            </div>

            <p className="mt-1.5 text-[11px] leading-relaxed text-txt-secondary">
              {match.explanation}
            </p>

            {match.overlapAreas.length > 0 ? (
              <div className="mt-1.5 flex flex-wrap gap-1">
                {match.overlapAreas.map((area) => (
                  <Badge key={area} tone="neutral" className="text-[10px]">
                    {area}
                  </Badge>
                ))}
              </div>
            ) : null}
          </li>
        ))}
      </ul>

      <p className="text-[10px] text-txt-muted">
        Review manually before closing or linking — DevTrack never auto-merges issues from
        similarity scores alone.
      </p>
    </div>
  );
}
