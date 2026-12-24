import { forwardRef, type InputHTMLAttributes, type ReactNode } from "react";

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string | undefined;
  hint?: string | undefined;
  error?: string | undefined;
  leftIcon?: ReactNode | undefined;
  rightSlot?: ReactNode | undefined;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ label, hint, error, leftIcon, rightSlot, id, className = "", ...props }, ref) => {
    const inputId = id ?? props.name;

    return (
      <div className="space-y-1.5">
        {label ? (
          <label
            htmlFor={inputId}
            className="block text-xs font-medium tracking-tight text-txt-secondary"
          >
            {label}
          </label>
        ) : null}

        <div className="relative flex items-center">
          {leftIcon ? (
            <span className="pointer-events-none absolute left-3 text-txt-muted">{leftIcon}</span>
          ) : null}

          <input
            ref={ref}
            id={inputId}
            aria-invalid={error ? "true" : undefined}
            className={`h-9 w-full rounded-xl border bg-sidebar text-xs text-txt-primary placeholder:text-txt-muted transition-colors focus:border-border-focus focus:outline-none disabled:cursor-not-allowed disabled:opacity-50 ${
              error ? "border-danger" : "border-border-subtle hover:border-border-strong"
            } ${leftIcon ? "pl-9" : "pl-3.5"} ${rightSlot ? "pr-10" : "pr-3.5"} ${className}`}
            {...props}
          />

          {rightSlot ? (
            <span className="absolute right-2.5 flex items-center">{rightSlot}</span>
          ) : null}
        </div>

        {error ? (
          <p className="text-[11px] text-danger">{error}</p>
        ) : hint ? (
          <p className="text-[11px] text-txt-muted">{hint}</p>
        ) : null}
      </div>
    );
  },
);

Input.displayName = "Input";
