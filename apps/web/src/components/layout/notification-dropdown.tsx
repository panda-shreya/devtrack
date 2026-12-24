"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRightLeft,
  Bell,
  Check,
  CheckCheck,
  Clock,
  MailPlus,
  MessageSquare,
  RefreshCw,
  UserCheck,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { IconCircleButton } from "@/components/ui/icon-circle-button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  scanWorkspaceDeadlines,
} from "@/lib/api/notifications.api";
import { getApiErrorMessage } from "@/lib/api-client";
import type { NotificationDto } from "@/lib/types";

function renderNotificationIcon(type: string) {
  switch (type) {
    case "ISSUE_ASSIGNED":
      return <UserCheck className="h-3.5 w-3.5 text-accent-hover" />;
    case "ISSUE_STATUS_CHANGED":
      return <ArrowRightLeft className="h-3.5 w-3.5 text-status-progress" />;
    case "COMMENT_ADDED":
      return <MessageSquare className="h-3.5 w-3.5 text-status-done" />;
    case "WORKSPACE_INVITATION":
      return <MailPlus className="h-3.5 w-3.5 text-accent-hover" />;
    case "DEADLINE_APPROACHING":
      return <Clock className="h-3.5 w-3.5 text-warning" />;
    default:
      return <Bell className="h-3.5 w-3.5 text-txt-secondary" />;
  }
}

function formatNotificationTime(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleString("en-US", {
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function NotificationDropdown({
  activeWorkspaceId,
  enabled,
}: {
  activeWorkspaceId: string | null;
  enabled: boolean;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [open, setOpen] = useState(false);
  const [unreadOnly, setUnreadOnly] = useState(false);

  const notificationsQuery = useQuery({
    queryKey: ["notifications", { unreadOnly }],
    queryFn: () =>
      listNotifications({
        page: 1,
        limit: 20,
        unreadOnly,
      }),
    enabled,
    refetchInterval: 30000,
  });

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const invalidateAll = async () => {
    await queryClient.invalidateQueries({ queryKey: ["notifications"] });
  };

  const markReadMutation = useMutation({
    mutationFn: markNotificationRead,
    onSuccess: invalidateAll,
  });

  const markAllMutation = useMutation({
    mutationFn: () => markAllNotificationsRead(),
    onSuccess: invalidateAll,
  });

  const scanDeadlinesMutation = useMutation({
    mutationFn: () => scanWorkspaceDeadlines(activeWorkspaceId ?? "", 48),
    onSuccess: invalidateAll,
  });

  const unreadCount = notificationsQuery.data?.unreadCount ?? 0;
  const items = notificationsQuery.data?.items ?? [];

  const handleNotificationClick = (item: NotificationDto) => {
    if (!item.isRead) {
      markReadMutation.mutate(item.id);
    }
    if (item.linkUrl) {
      setOpen(false);
      router.push(item.linkUrl);
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <IconCircleButton
        onClick={() => setOpen((prev) => !prev)}
        label="Notifications"
        icon={Bell}
        badgeCount={unreadCount}
        ariaExpanded={open}
      />

      {open ? (
        <div
          role="dialog"
          aria-label="Notifications"
          className="absolute right-0 top-12 z-50 w-[340px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-[18px] border border-border-strong bg-surface shadow-drag sm:w-[390px]"
        >
          <div className="flex items-center justify-between border-b border-border-subtle px-4 py-3">
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-txt-primary">Notifications</span>
              <Badge
                tone={unreadCount > 0 ? "accent" : "neutral"}
                className="font-mono text-[10px]"
              >
                {unreadCount} unread
              </Badge>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setUnreadOnly((prev) => !prev)}
                className={`rounded-full border px-2.5 py-0.5 text-[10px] font-medium transition-colors ${
                  unreadOnly
                    ? "border-accent-glow/40 bg-accent-primary/15 text-accent-hover"
                    : "border-border-subtle bg-sidebar text-txt-secondary hover:text-txt-primary"
                }`}
              >
                {unreadOnly ? "Unread" : "All"}
              </button>

              {unreadCount > 0 ? (
                <button
                  type="button"
                  disabled={markAllMutation.isPending}
                  onClick={() => markAllMutation.mutate()}
                  className="inline-flex items-center gap-1 rounded-full border border-border-subtle bg-sidebar px-2.5 py-0.5 text-[10px] text-txt-secondary transition-colors hover:border-border-strong hover:text-txt-primary disabled:opacity-50"
                >
                  <CheckCheck className="h-3 w-3" />
                  <span>Mark all</span>
                </button>
              ) : null}
            </div>
          </div>

          <div className="max-h-[380px] overflow-y-auto divide-y divide-border-subtle">
            {notificationsQuery.isLoading ? (
              <div className="space-y-2.5 p-4">
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
              </div>
            ) : notificationsQuery.isError ? (
              <div className="space-y-2 p-4 text-xs text-danger">
                <p>{getApiErrorMessage(notificationsQuery.error)}</p>
                <Button
                  size="sm"
                  variant="secondary"
                  leftIcon={<RefreshCw className="h-3 w-3" />}
                  onClick={() => void notificationsQuery.refetch()}
                >
                  Retry
                </Button>
              </div>
            ) : items.length === 0 ? (
              <div className="px-4 py-8 text-center">
                <Bell className="mx-auto mb-2 h-5 w-5 text-txt-muted" />
                <p className="text-xs font-medium text-txt-primary">
                  {unreadOnly ? "No unread notifications" : "All caught up"}
                </p>
                <p className="mt-1 text-[11px] text-txt-muted">
                  Assignments, status updates, comments, invites, and deadline alerts appear here.
                </p>
              </div>
            ) : (
              items.map((item) => (
                <div
                  key={item.id}
                  className={`flex items-start justify-between gap-2.5 px-4 py-3 text-xs transition-colors ${
                    item.isRead
                      ? "bg-surface hover:bg-elevated/40"
                      : "bg-elevated/60 hover:bg-elevated"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleNotificationClick(item)}
                    className="flex min-w-0 flex-1 items-start gap-2.5 text-left"
                  >
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-border-subtle bg-sidebar">
                      {renderNotificationIcon(item.type)}
                    </span>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center gap-1.5">
                        {!item.isRead ? (
                          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent-primary" />
                        ) : null}
                        <p className="truncate font-medium text-txt-primary">{item.title}</p>
                      </div>
                      <p className="line-clamp-2 text-[11px] leading-relaxed text-txt-secondary">
                        {item.body}
                      </p>
                      <p className="font-mono text-[10px] text-txt-muted">
                        {formatNotificationTime(item.createdAt)}
                      </p>
                    </div>
                  </button>

                  {!item.isRead ? (
                    <button
                      type="button"
                      aria-label={`Mark notification "${item.title}" read`}
                      title="Mark as read"
                      disabled={markReadMutation.isPending}
                      onClick={(e) => {
                        e.stopPropagation();
                        markReadMutation.mutate(item.id);
                      }}
                      className="mt-1 shrink-0 rounded-md p-1 text-txt-muted transition-colors hover:bg-sidebar hover:text-txt-primary"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </div>
              ))
            )}
          </div>

          {activeWorkspaceId ? (
            <div className="flex items-center justify-between border-t border-border-subtle bg-sidebar/70 px-4 py-2 text-[11px] text-txt-muted">
              <span>Upcoming 48h deadlines</span>
              <button
                type="button"
                disabled={scanDeadlinesMutation.isPending}
                onClick={() => scanDeadlinesMutation.mutate()}
                className="font-medium text-accent-hover hover:underline disabled:opacity-50"
              >
                {scanDeadlinesMutation.isPending ? "Checking..." : "Check now"}
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
