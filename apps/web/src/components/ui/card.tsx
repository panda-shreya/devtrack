import type { HTMLAttributes, ReactNode } from "react";

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  variant?: "default" | "elevated" | "danger" | undefined;
}

const CARD_VARIANTS = {
  default: "border-border-subtle bg-surface",
  elevated: "border-border-strong bg-elevated",
  danger: "border-danger-border bg-surface",
} as const;

export function Card({ variant = "default", className = "", children, ...props }: CardProps) {
  return (
    <div className={`rounded-card border ${CARD_VARIANTS[variant]} ${className}`} {...props}>
      {children}
    </div>
  );
}

export function CardHeader({
  className = "",
  children,
}: {
  className?: string | undefined;
  children: ReactNode;
}) {
  return (
    <div className={`flex items-start justify-between gap-3 p-5 pb-3 ${className}`}>{children}</div>
  );
}

export function CardTitle({
  className = "",
  children,
}: {
  className?: string | undefined;
  children: ReactNode;
}) {
  return (
    <h3 className={`text-[15px] font-medium tracking-tight text-txt-primary ${className}`}>
      {children}
    </h3>
  );
}

export function CardDescription({
  className = "",
  children,
}: {
  className?: string | undefined;
  children: ReactNode;
}) {
  return <p className={`text-xs text-txt-muted ${className}`}>{children}</p>;
}

export function CardContent({
  className = "",
  children,
}: {
  className?: string | undefined;
  children: ReactNode;
}) {
  return <div className={`px-5 pb-5 ${className}`}>{children}</div>;
}
