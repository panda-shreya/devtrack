export interface AvatarMember {
  id: string;
  name: string;
  colorClass?: string | undefined;
}

const VIOLET_SURFACE_TONES = [
  "bg-[#3b3566] text-white border border-white/10",
  "bg-[#5b4fc4] text-white border border-white/10",
  "bg-[#8b7cf6] text-white border border-white/15",
] as const;

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  const first = parts[0]?.[0] ?? "D";
  const second = parts[1]?.[0] ?? "";
  return `${first}${second}`.toUpperCase();
}

export function Avatar({
  name,
  colorClass,
  size = "md",
  variant = "circle",
}: {
  name: string;
  colorClass?: string | undefined;
  size?: "sm" | "md" | undefined;
  variant?: "circle" | "square" | undefined;
}) {
  const index = name.charCodeAt(0) % VIOLET_SURFACE_TONES.length;
  const resolvedColor =
    variant === "square"
      ? "bg-accent-primary text-white border border-white/20"
      : (colorClass ??
        VIOLET_SURFACE_TONES[index] ??
        "bg-[#5b4fc4] text-white border border-white/10");

  const sizeClass =
    variant === "square"
      ? "h-9 w-9 text-xs rounded-xl"
      : size === "sm"
        ? "h-6 w-6 text-[10px] rounded-full"
        : "h-7 w-7 text-[10px] rounded-full";

  return (
    <span
      title={name}
      className={`inline-flex shrink-0 items-center justify-center font-medium tracking-tight ring-2 ring-surface ${sizeClass} ${resolvedColor}`}
    >
      {getInitials(name)}
    </span>
  );
}

export function AvatarStack({
  members,
  maxVisible = 3,
}: {
  members: readonly AvatarMember[];
  maxVisible?: number | undefined;
}) {
  const visible = members.slice(0, maxVisible);
  const remaining = members.length - visible.length;

  return (
    <div className="flex items-center gap-1">
      {visible.map((member) => (
        <Avatar
          key={member.id}
          name={member.name}
          size="sm"
          {...(member.colorClass ? { colorClass: member.colorClass } : {})}
        />
      ))}
      {remaining > 0 ? (
        <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full border border-border-strong bg-elevated px-1.5 text-[10px] font-medium text-txt-secondary ring-2 ring-surface">
          +{remaining}
        </span>
      ) : null}
    </div>
  );
}
