import { Loader2 } from "lucide-react";
import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";

export type ButtonVariant = "primary" | "secondary" | "outline" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-gradient-to-b from-[#a594ff] to-[#7b61ff] text-white border border-white/20 hover:brightness-105",
  secondary: "bg-elevated text-txt-primary hover:bg-mutedbg border border-border-strong",
  outline:
    "bg-transparent text-txt-secondary hover:bg-elevated hover:text-txt-primary border border-border-strong",
  ghost:
    "bg-transparent text-txt-secondary hover:bg-elevated hover:text-txt-primary border border-transparent",
  danger: "bg-danger-bg text-danger hover:bg-danger/20 border border-danger-border",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: "h-8 px-3 text-xs gap-1.5 rounded-full",
  md: "h-9 px-4 text-[13px] font-medium gap-1.5 rounded-full",
  lg: "h-10 px-5 text-[13px] font-medium gap-2 rounded-full",
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant | undefined;
  size?: ButtonSize | undefined;
  loading?: boolean | undefined;
  leftIcon?: ReactNode | undefined;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = "primary",
      size = "md",
      loading = false,
      disabled,
      leftIcon,
      className = "",
      children,
      type = "button",
      ...props
    },
    ref,
  ) => {
    const isDisabled = Boolean(disabled) || loading;

    return (
      <button
        ref={ref}
        type={type}
        disabled={isDisabled}
        className={`inline-flex items-center justify-center font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus disabled:pointer-events-none disabled:opacity-65 ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
        {...props}
      >
        {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : leftIcon}
        {children}
      </button>
    );
  },
);

Button.displayName = "Button";
