"use client";

import { Calendar, ChevronDown } from "lucide-react";
import { useEffect, useState } from "react";
import type { DashboardRange } from "../types";

const RANGE_OPTIONS: readonly { value: DashboardRange; label: string }[] = [
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
  { value: "90d", label: "Last 90 days" },
];

export function DateRangePicker({
  value,
  onChange,
}: {
  value: DashboardRange;
  onChange: (next: DashboardRange) => void;
}) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  const activeLabel = RANGE_OPTIONS.find((item) => item.value === value)?.label ?? "Last 30 days";

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        className="inline-flex h-10 items-center gap-2 rounded-full border border-border-subtle bg-surface px-4 text-[13px] text-txt-primary transition-colors hover:border-border-strong hover:bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
      >
        <Calendar className="h-3.5 w-3.5 text-txt-secondary" strokeWidth={1.75} />
        <span>{activeLabel}</span>
        <ChevronDown className="h-3.5 w-3.5 text-txt-muted" strokeWidth={1.75} />
      </button>

      {open ? (
        <div className="absolute right-0 top-12 z-30 w-44 rounded-inner border border-border-strong bg-surface p-1.5 shadow-drag">
          {RANGE_OPTIONS.map((option) => {
            const selected = option.value === value;
            return (
              <button
                key={option.value}
                type="button"
                onClick={() => {
                  onChange(option.value);
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs transition-colors ${
                  selected
                    ? "bg-elevated font-medium text-txt-primary"
                    : "text-txt-secondary hover:bg-elevated/60 hover:text-txt-primary"
                }`}
              >
                <span>{option.label}</span>
                <span className="font-mono text-[10px] text-txt-muted">{option.value}</span>
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
