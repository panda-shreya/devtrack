"use client";

import {
  SOCKET_EVENTS,
  type RealtimeCommentEvent,
  type RealtimeIssueEvent,
  type RealtimeNotificationEvent,
} from "@devtrack/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { getAccessToken, performTokenRefresh } from "@/lib/api-client";
import { createDevTrackSocket } from "@/lib/socket-client";

export type RealtimeStatus = "disconnected" | "connecting" | "connected";

export interface LiveNotificationBanner {
  id: string;
  title: string;
  body: string;
  issueKey?: string | undefined;
}

export function useWorkspaceRealtime(
  workspaceId: string | null,
  authenticated: boolean,
): {
  realtimeStatus: RealtimeStatus;
  liveBanner: LiveNotificationBanner | null;
  dismissLiveBanner: () => void;
} {
  const queryClient = useQueryClient();
  const [realtimeStatus, setRealtimeStatus] = useState<RealtimeStatus>("disconnected");
  const [liveBanner, setLiveBanner] = useState<LiveNotificationBanner | null>(null);

  useEffect(() => {
    if (!authenticated || !workspaceId) {
      setRealtimeStatus("disconnected");
      return;
    }

    const token = getAccessToken();
    if (!token) {
      setRealtimeStatus("disconnected");
      return;
    }

    setRealtimeStatus("connecting");
    const socket = createDevTrackSocket(token);
    let active = true;
    let bannerTimer: ReturnType<typeof setTimeout> | null = null;

    const joinActiveWorkspace = () => {
      socket.emit(SOCKET_EVENTS.WORKSPACE_JOIN, workspaceId, (ack?: { ok?: boolean }) => {
        if (!active) return;
        setRealtimeStatus(ack?.ok ? "connected" : "disconnected");
      });
    };

    const handleIssueEvent = (payload: RealtimeIssueEvent) => {
      if (payload.workspaceId !== workspaceId) return;
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: ["issues", workspaceId] }),
        queryClient.invalidateQueries({ queryKey: ["projects", workspaceId] }),
        queryClient.invalidateQueries({ queryKey: ["analytics", workspaceId] }),
        queryClient.invalidateQueries({ queryKey: ["workspace-activities", workspaceId] }),
        queryClient.invalidateQueries({ queryKey: ["workspace-labels", workspaceId] }),
        queryClient.invalidateQueries({
          queryKey: ["issue-detail", workspaceId, payload.issueKey],
        }),
        queryClient.invalidateQueries({ queryKey: ["issue-detail", workspaceId, payload.issueId] }),
        queryClient.invalidateQueries({
          queryKey: ["issue-activities", workspaceId, payload.issueKey],
        }),
      ]);
    };

    const handleCommentEvent = (payload: RealtimeCommentEvent) => {
      if (payload.workspaceId !== workspaceId) return;
      void Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["issue-comments", workspaceId, payload.issueKey],
        }),
        queryClient.invalidateQueries({
          queryKey: ["issue-comments", workspaceId, payload.issueId],
        }),
        queryClient.invalidateQueries({
          queryKey: ["issue-activities", workspaceId, payload.issueKey],
        }),
        queryClient.invalidateQueries({ queryKey: ["workspace-activities", workspaceId] }),
        queryClient.invalidateQueries({ queryKey: ["analytics", workspaceId] }),
      ]);
    };

    const handleNotificationEvent = (payload: RealtimeNotificationEvent) => {
      void queryClient.invalidateQueries({ queryKey: ["notifications"] });
      setLiveBanner({
        id: `${payload.timestamp}-${payload.title}`,
        title: payload.title,
        body: payload.body,
        ...(payload.issueKey ? { issueKey: payload.issueKey } : {}),
      });
      if (bannerTimer) clearTimeout(bannerTimer);
      bannerTimer = setTimeout(() => {
        if (active) setLiveBanner(null);
      }, 6000);
    };

    socket.on("connect", joinActiveWorkspace);
    socket.on("disconnect", () => {
      if (active) setRealtimeStatus("disconnected");
    });

    socket.on("connect_error", () => {
      if (!active) return;
      setRealtimeStatus("connecting");
      void performTokenRefresh().then((session) => {
        if (active && session?.accessToken) {
          socket.auth = { token: session.accessToken };
        }
      });
    });

    socket.on(SOCKET_EVENTS.ISSUE_CREATED, handleIssueEvent);
    socket.on(SOCKET_EVENTS.ISSUE_UPDATED, handleIssueEvent);
    socket.on(SOCKET_EVENTS.ISSUE_ARCHIVED, handleIssueEvent);
    socket.on(SOCKET_EVENTS.ISSUE_RESTORED, handleIssueEvent);
    socket.on(SOCKET_EVENTS.KANBAN_MOVED, handleIssueEvent);
    socket.on(SOCKET_EVENTS.COMMENT_CREATED, handleCommentEvent);
    socket.on(SOCKET_EVENTS.COMMENT_UPDATED, handleCommentEvent);
    socket.on(SOCKET_EVENTS.COMMENT_DELETED, handleCommentEvent);
    socket.on(SOCKET_EVENTS.NOTIFICATION_CREATED, handleNotificationEvent);

    return () => {
      active = false;
      if (bannerTimer) clearTimeout(bannerTimer);
      if (socket.connected) {
        socket.emit(SOCKET_EVENTS.WORKSPACE_LEAVE, workspaceId);
      }
      socket.disconnect();
    };
  }, [authenticated, queryClient, workspaceId]);

  return {
    realtimeStatus,
    liveBanner,
    dismissLiveBanner: () => setLiveBanner(null),
  };
}
