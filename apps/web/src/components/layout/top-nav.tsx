"use client";

import {
  BarChart3,
  ChevronDown,
  CircleDot,
  FolderKanban,
  LayoutGrid,
  LogOut,
  Menu,
  Plus,
  Search,
  Settings,
  Sparkles,
  Terminal,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { IconCircleButton, IconCircleLink } from "@/components/ui/icon-circle-button";
import type { UserDto, WorkspaceDto } from "@/lib/types";
import { NotificationDropdown } from "./notification-dropdown";

const PRIMARY_TABS = [
  { href: "/dashboard", label: "Overview", icon: LayoutGrid },
  { href: "/projects", label: "Projects", icon: FolderKanban },
  { href: "/issues", label: "Issues", icon: CircleDot },
  { href: "/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/assistant", label: "Assistant", icon: Sparkles },
] as const;

export interface WorkspaceOption {
  id: string;
  name: string;
  membersCount: number;
}

export function TopNav({
  workspaces,
  activeWorkspace,
  user,
  realtimeConnected = false,
  onSelectWorkspace,
  onOpenCreateWorkspace,
  onOpenQuickActions,
  onLogout,
}: {
  workspaces: readonly WorkspaceDto[];
  activeWorkspace: WorkspaceDto | null;
  user: UserDto | null;
  realtimeConnected?: boolean;
  onSelectWorkspace: (ws: WorkspaceDto) => void;
  onOpenCreateWorkspace: () => void;
  onOpenQuickActions: () => void;
  onLogout: () => void;
}) {
  const pathname = usePathname();
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="relative z-30">
      <div className="flex h-14 items-center justify-between gap-3 rounded-[20px] border border-border-subtle bg-surface px-4">
        {/* Left: Brand + compact workspace switcher */}
        <div className="relative flex items-center gap-3">
          <Link href="/dashboard" className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-accent-primary text-white">
              <Terminal className="h-4 w-4" strokeWidth={2} />
            </span>
            <span className="text-[18px] font-semibold tracking-tight text-txt-primary">
              DevTrack
            </span>
          </Link>

          <button
            type="button"
            onClick={() => {
              setSwitcherOpen((prev) => !prev);
              setUserMenuOpen(false);
            }}
            aria-expanded={switcherOpen}
            className="hidden items-center gap-1.5 rounded-full border border-border-subtle bg-sidebar px-3 py-1 text-xs text-txt-secondary transition-colors hover:border-border-strong hover:text-txt-primary sm:inline-flex"
          >
            <span className="max-w-[130px] truncate">
              {activeWorkspace ? activeWorkspace.name : "Create Workspace"}
            </span>
            <ChevronDown className="h-3 w-3 text-txt-muted" />
          </button>

          {switcherOpen ? (
            <div className="absolute left-0 top-12 z-40 w-60 rounded-[14px] border border-border-strong bg-surface p-1.5 shadow-drag">
              {workspaces.length === 0 ? (
                <p className="px-3 py-2 text-[11px] text-txt-muted">No workspaces yet</p>
              ) : (
                workspaces.map((ws) => {
                  const selected = ws.id === activeWorkspace?.id;
                  return (
                    <button
                      key={ws.id}
                      type="button"
                      onClick={() => {
                        onSelectWorkspace(ws);
                        setSwitcherOpen(false);
                      }}
                      className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs transition-colors ${
                        selected
                          ? "bg-elevated font-medium text-txt-primary"
                          : "text-txt-secondary hover:bg-elevated/60 hover:text-txt-primary"
                      }`}
                    >
                      <span className="truncate">{ws.name}</span>
                      <span className="font-mono text-[10px] text-txt-muted">{ws.role}</span>
                    </button>
                  );
                })
              )}

              <div className="mt-1 border-t border-border-subtle pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setSwitcherOpen(false);
                    onOpenCreateWorkspace();
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-accent-hover transition-colors hover:bg-elevated"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>New workspace</span>
                </button>
              </div>
            </div>
          ) : null}
        </div>

        {/* Center: Pill segmented navigation (md+) */}
        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-1 rounded-full border border-border-subtle bg-sidebar p-1 md:flex"
        >
          {PRIMARY_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = pathname.startsWith(tab.href);

            return (
              <Link
                key={tab.href}
                href={tab.href}
                className={`inline-flex h-9 items-center gap-2 rounded-full px-4 text-[13px] transition-colors ${
                  isActive
                    ? "bg-white font-medium text-black"
                    : "text-txt-secondary hover:text-txt-primary"
                }`}
              >
                <Icon className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span>{tab.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Right: Live status + Pill cluster with circular tools + square violet avatar */}
        <div className="relative flex items-center gap-2">
          {activeWorkspace ? (
            <span
              title={
                realtimeConnected
                  ? "Connected to real-time workspace updates"
                  : "Reconnecting real-time channel"
              }
              className="hidden items-center gap-1.5 rounded-full border border-border-subtle bg-sidebar px-2.5 py-1 text-[10px] font-medium text-txt-secondary lg:inline-flex"
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  realtimeConnected ? "bg-success" : "bg-warning"
                }`}
              />
              <span>{realtimeConnected ? "Live" : "Syncing"}</span>
            </span>
          ) : null}

          <div className="flex items-center gap-1.5 rounded-full border border-border-subtle bg-sidebar p-1">
            <IconCircleButton
              onClick={onOpenQuickActions}
              label="Quick actions (Ctrl+K)"
              icon={Search}
            />
            <NotificationDropdown
              activeWorkspaceId={activeWorkspace?.id ?? null}
              enabled={Boolean(user)}
            />
            <IconCircleLink href="/settings" label="Settings" icon={Settings} />
          </div>

          <button
            type="button"
            onClick={() => {
              setUserMenuOpen((prev) => !prev);
              setSwitcherOpen(false);
            }}
            aria-label="Account menu"
            aria-expanded={userMenuOpen}
            className="hidden rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus sm:inline-flex"
          >
            <Avatar name={user?.name ?? "DevTrack User"} variant="square" />
          </button>

          {userMenuOpen ? (
            <div className="absolute right-0 top-12 z-40 w-60 rounded-[14px] border border-border-strong bg-surface p-2 shadow-drag">
              <div className="border-b border-border-subtle px-2.5 pb-2.5 pt-1">
                <p className="truncate text-xs font-medium text-txt-primary">
                  {user?.name ?? "Authenticated User"}
                </p>
                <p className="truncate text-[11px] text-txt-muted">{user?.email ?? ""}</p>
                {activeWorkspace ? (
                  <div className="mt-1.5">
                    <Badge tone="accent" className="font-mono text-[10px]">
                      {activeWorkspace.role}
                    </Badge>
                  </div>
                ) : null}
              </div>

              <button
                type="button"
                onClick={() => {
                  setUserMenuOpen(false);
                  onLogout();
                }}
                className="mt-1.5 flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-danger transition-colors hover:bg-danger-bg"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sign out</span>
              </button>
            </div>
          ) : null}

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileOpen}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-border-strong text-txt-secondary hover:bg-elevated hover:text-txt-primary md:hidden"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Mobile dropdown panel */}
      {mobileOpen ? (
        <div className="mt-2 space-y-3 rounded-[18px] border border-border-strong bg-surface p-4 shadow-drag md:hidden">
          <div className="space-y-1">
            {[...PRIMARY_TABS, { href: "/settings", label: "Settings", icon: Settings }].map(
              (item) => {
                const Icon = item.icon;
                const isActive = pathname.startsWith(item.href);

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium transition-colors ${
                      isActive
                        ? "bg-white text-black"
                        : "text-txt-secondary hover:bg-elevated hover:text-txt-primary"
                    }`}
                  >
                    <Icon className="h-4 w-4" strokeWidth={1.75} />
                    <span>{item.label}</span>
                  </Link>
                );
              },
            )}
          </div>

          <div className="border-t border-border-subtle pt-3">
            <div className="mb-1.5 flex items-center justify-between px-1">
              <p className="text-[10px] font-medium uppercase tracking-wider text-txt-muted">
                Workspaces
              </p>
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onOpenCreateWorkspace();
                }}
                className="text-[11px] font-medium text-accent-hover hover:underline"
              >
                + New
              </button>
            </div>
            <div className="space-y-1">
              {workspaces.map((ws) => (
                <button
                  key={ws.id}
                  type="button"
                  onClick={() => {
                    onSelectWorkspace(ws);
                    setMobileOpen(false);
                  }}
                  className={`flex w-full items-center justify-between rounded-xl px-3 py-1.5 text-xs ${
                    ws.id === activeWorkspace?.id
                      ? "bg-elevated font-medium text-txt-primary"
                      : "text-txt-secondary hover:bg-elevated/60"
                  }`}
                >
                  <span>{ws.name}</span>
                  <span className="font-mono text-[10px] text-txt-muted">{ws.role}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="border-t border-border-subtle pt-3">
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onLogout();
              }}
              className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-danger hover:bg-danger-bg"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sign out ({user?.name ?? "User"})</span>
            </button>
          </div>
        </div>
      ) : null}
    </header>
  );
}
