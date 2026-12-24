import {
  SOCKET_EVENTS,
  type RealtimeCommentEvent,
  type RealtimeIssueEvent,
  type RealtimeNotificationEvent,
} from "@devtrack/shared";
import type { Server } from "socket.io";

export function workspaceRoom(workspaceId: string): string {
  return `workspace:${workspaceId}`;
}

export function userRoom(userId: string): string {
  return `user:${userId}`;
}

export interface RealtimeEventBus {
  emitIssueCreated(payload: RealtimeIssueEvent): void;
  emitIssueUpdated(payload: RealtimeIssueEvent): void;
  emitIssueArchived(payload: RealtimeIssueEvent): void;
  emitIssueRestored(payload: RealtimeIssueEvent): void;
  emitKanbanMoved(payload: RealtimeIssueEvent): void;
  emitCommentCreated(payload: RealtimeCommentEvent): void;
  emitCommentUpdated(payload: RealtimeCommentEvent): void;
  emitCommentDeleted(payload: RealtimeCommentEvent): void;
  emitNotification(payload: RealtimeNotificationEvent): void;
}

export class NoopRealtimeEventBus implements RealtimeEventBus {
  emitIssueCreated(): void {}
  emitIssueUpdated(): void {}
  emitIssueArchived(): void {}
  emitIssueRestored(): void {}
  emitKanbanMoved(): void {}
  emitCommentCreated(): void {}
  emitCommentUpdated(): void {}
  emitCommentDeleted(): void {}
  emitNotification(): void {}
}

/**
 * Emits domain events strictly into verified workspace rooms or recipient user rooms.
 */
export class SocketIoRealtimeBus implements RealtimeEventBus {
  private io: Server | null = null;

  attachServer(io: Server): void {
    this.io = io;
  }

  emitIssueCreated(payload: RealtimeIssueEvent): void {
    this.io?.to(workspaceRoom(payload.workspaceId)).emit(SOCKET_EVENTS.ISSUE_CREATED, payload);
  }

  emitIssueUpdated(payload: RealtimeIssueEvent): void {
    this.io?.to(workspaceRoom(payload.workspaceId)).emit(SOCKET_EVENTS.ISSUE_UPDATED, payload);
  }

  emitIssueArchived(payload: RealtimeIssueEvent): void {
    this.io?.to(workspaceRoom(payload.workspaceId)).emit(SOCKET_EVENTS.ISSUE_ARCHIVED, payload);
  }

  emitIssueRestored(payload: RealtimeIssueEvent): void {
    this.io?.to(workspaceRoom(payload.workspaceId)).emit(SOCKET_EVENTS.ISSUE_RESTORED, payload);
  }

  emitKanbanMoved(payload: RealtimeIssueEvent): void {
    this.io?.to(workspaceRoom(payload.workspaceId)).emit(SOCKET_EVENTS.KANBAN_MOVED, payload);
  }

  emitCommentCreated(payload: RealtimeCommentEvent): void {
    this.io?.to(workspaceRoom(payload.workspaceId)).emit(SOCKET_EVENTS.COMMENT_CREATED, payload);
  }

  emitCommentUpdated(payload: RealtimeCommentEvent): void {
    this.io?.to(workspaceRoom(payload.workspaceId)).emit(SOCKET_EVENTS.COMMENT_UPDATED, payload);
  }

  emitCommentDeleted(payload: RealtimeCommentEvent): void {
    this.io?.to(workspaceRoom(payload.workspaceId)).emit(SOCKET_EVENTS.COMMENT_DELETED, payload);
  }

  emitNotification(payload: RealtimeNotificationEvent): void {
    if (!this.io || payload.userIds.length === 0) return;
    const uniqueRecipients = new Set(payload.userIds);
    for (const userId of uniqueRecipients) {
      this.io.to(userRoom(userId)).emit(SOCKET_EVENTS.NOTIFICATION_CREATED, payload);
    }
  }
}
