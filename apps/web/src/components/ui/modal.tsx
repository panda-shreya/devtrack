"use client";

import { X } from "lucide-react";
import { useEffect, type ReactNode } from "react";

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string | undefined;
  children: ReactNode;
  footer?: ReactNode | undefined;
  maxWidthClass?: string | undefined;
}

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  maxWidthClass = "max-w-lg",
}: ModalProps) {
  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="devtrack-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      <div aria-hidden="true" onClick={onClose} className="fixed inset-0 bg-black/80" />

      <div
        className={`relative z-10 w-full ${maxWidthClass} rounded-[20px] border border-border-strong bg-surface shadow-drag`}
      >
        <div className="flex items-start justify-between border-b border-border-subtle px-5 py-4">
          <div className="space-y-1">
            <h2 id="devtrack-modal-title" className="text-[15px] font-medium text-txt-primary">
              {title}
            </h2>
            {description ? <p className="text-xs text-txt-muted">{description}</p> : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border-subtle text-txt-muted transition-colors hover:border-border-strong hover:bg-elevated hover:text-txt-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>

        <div className="p-5">{children}</div>

        {footer ? (
          <div className="flex items-center justify-end gap-2 border-t border-border-subtle px-5 py-3.5">
            {footer}
          </div>
        ) : null}
      </div>
    </div>
  );
}
