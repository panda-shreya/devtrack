import { ArrowUpRight, type LucideIcon } from "lucide-react";
import Link from "next/link";

const CIRCLE_BUTTON_CLASS =
  "relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border-strong bg-transparent text-txt-secondary transition-colors hover:bg-elevated hover:text-txt-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus";

export function IconCircleLink({
  href,
  label,
  icon: Icon = ArrowUpRight,
  className = "",
}: {
  href: string;
  label: string;
  icon?: LucideIcon | undefined;
  className?: string | undefined;
}) {
  return (
    <Link
      href={href}
      aria-label={label}
      title={label}
      className={`${CIRCLE_BUTTON_CLASS} ${className}`}
    >
      <Icon className="h-4 w-4" strokeWidth={1.75} />
    </Link>
  );
}

export function IconCircleButton({
  onClick,
  label,
  icon: Icon,
  badgeCount,
  ariaExpanded,
  className = "",
}: {
  onClick: () => void;
  label: string;
  icon: LucideIcon;
  badgeCount?: number | undefined;
  ariaExpanded?: boolean | undefined;
  className?: string | undefined;
}) {
  const hasBadge = typeof badgeCount === "number" && badgeCount > 0;

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      {...(ariaExpanded !== undefined ? { "aria-expanded": ariaExpanded } : {})}
      className={`${CIRCLE_BUTTON_CLASS} ${className}`}
    >
      <Icon className="h-4 w-4" strokeWidth={1.75} />
      {hasBadge ? (
        <span className="absolute -right-0.5 -top-0.5 inline-flex min-w-[16px] items-center justify-center rounded-full bg-accent-primary px-1 font-mono text-[9px] font-semibold leading-4 text-white">
          {badgeCount > 99 ? "99+" : badgeCount}
        </span>
      ) : null}
    </button>
  );
}
