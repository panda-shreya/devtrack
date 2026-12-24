import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export function AiCallout({
  icon: Icon,
  lead,
  children,
}: {
  icon: LucideIcon;
  lead: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-start gap-2.5 rounded-inner border border-border-subtle bg-elevated p-3 text-xs leading-relaxed text-txt-secondary">
      <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent-hover" strokeWidth={1.75} />
      <div className="min-w-0 flex-1">
        <span className="font-semibold text-txt-primary">{lead}</span> {children}
      </div>
    </div>
  );
}
