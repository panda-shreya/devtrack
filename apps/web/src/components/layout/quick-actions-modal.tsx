"use client";

import {
  BarChart3,
  CircleDot,
  FolderKanban,
  LayoutDashboard,
  LogIn,
  Moon,
  Search,
  Settings,
  Sparkles,
  Sun,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useTheme } from "@/components/theme/theme-provider";
import { Modal } from "@/components/ui/modal";

interface QuickActionItem {
  id: string;
  label: string;
  hint: string;
  icon: typeof LayoutDashboard;
  run: () => void;
}

export function QuickActionsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (!open) setQuery("");
  }, [open]);

  const actions = useMemo<QuickActionItem[]>(() => {
    const navigate = (href: string) => {
      onClose();
      router.push(href);
    };

    return [
      {
        id: "nav-dashboard",
        label: "Go to Overview",
        hint: "/dashboard",
        icon: LayoutDashboard,
        run: () => navigate("/dashboard"),
      },
      {
        id: "nav-projects",
        label: "Go to Projects & Kanban",
        hint: "/projects",
        icon: FolderKanban,
        run: () => navigate("/projects"),
      },
      {
        id: "nav-issues",
        label: "Go to Issues",
        hint: "/issues",
        icon: CircleDot,
        run: () => navigate("/issues"),
      },
      {
        id: "nav-analytics",
        label: "Go to Analytics & DORA",
        hint: "/analytics",
        icon: BarChart3,
        run: () => navigate("/analytics"),
      },
      {
        id: "nav-assistant",
        label: "Go to AI Project Assistant",
        hint: "/assistant",
        icon: Sparkles,
        run: () => navigate("/assistant"),
      },
      {
        id: "nav-settings",
        label: "Go to Settings & Design System",
        hint: "/settings",
        icon: Settings,
        run: () => navigate("/settings"),
      },
      {
        id: "nav-login",
        label: "Go to Sign in",
        hint: "/login",
        icon: LogIn,
        run: () => navigate("/login"),
      },
      {
        id: "toggle-theme",
        label: `Switch to ${theme === "dark" ? "Light" : "Dark"} Theme`,
        hint: "Appearance",
        icon: theme === "dark" ? Sun : Moon,
        run: () => {
          toggleTheme();
          onClose();
        },
      },
    ];
  }, [onClose, router, theme, toggleTheme]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter(
      (item) => item.label.toLowerCase().includes(q) || item.hint.toLowerCase().includes(q),
    );
  }, [actions, query]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Quick Actions"
      description="Jump across DevTrack routes or toggle workspace appearance."
    >
      <div className="space-y-3">
        <div className="relative flex items-center">
          <Search className="pointer-events-none absolute left-3 h-4 w-4 text-txt-muted" />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Type a route or command..."
            className="h-9 w-full rounded-xl border border-border-subtle bg-sidebar pl-9 pr-3 text-xs text-txt-primary placeholder:text-txt-muted focus:border-border-focus focus:outline-none"
          />
        </div>

        <ul className="max-h-64 space-y-1 overflow-y-auto">
          {filtered.length === 0 ? (
            <li className="py-6 text-center text-xs text-txt-muted">No matching commands found.</li>
          ) : (
            filtered.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={item.run}
                    className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-xs text-txt-secondary transition-colors hover:bg-elevated hover:text-txt-primary focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-border-focus"
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="h-3.5 w-3.5 text-accent-primary" strokeWidth={1.75} />
                      <span className="font-medium">{item.label}</span>
                    </span>
                    <span className="font-mono text-[11px] text-txt-muted">{item.hint}</span>
                  </button>
                </li>
              );
            })
          )}
        </ul>
      </div>
    </Modal>
  );
}
