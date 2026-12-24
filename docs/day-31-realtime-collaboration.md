# Day 31 — Real-Time Collaboration with Socket.IO

## Overview

Day 31 adds authenticated **Socket.IO** real-time collaboration across `packages/shared`, `apps/api`, and `apps/web`. Workspace members receive live issue edits, Kanban drag-and-drop transitions, comment updates, and targeted personal notifications without refreshing the page—while enforcing JWT handshakes and backend RBAC room authorization.

## Key Changes

- **Shared Socket Contracts (`packages/shared`)**:
  - Exported `SOCKET_EVENTS` (`workspace:join`, `workspace:leave`, `issue:created`, `issue:updated`, `issue:archived`, `issue:restored`, `kanban:moved`, `comment:created`, `comment:updated`, `comment:deleted`, `notification:created`) and typed realtime payloads.
- **Authenticated Socket.IO Server (`apps/api/src/sockets/`)**:
  - `socket-server.ts`: Attaches Socket.IO to the Node `http.Server`, authenticates every handshake JWT via `verifyAccessToken`, auto-joins only `user:<userId>`, and verifies workspace membership via `WorkspaceMembershipResolver` before joining `workspace:<workspaceId>`.
  - `realtime-bus.ts`: `RealtimeEventBus`, `SocketIoRealtimeBus`, and `NoopRealtimeEventBus` wired through `IssueService`, `CommentService`, and `NotificationService`.
- **Frontend Realtime Sync (`apps/web`)**:
  - `src/lib/socket-client.ts` & `src/hooks/use-workspace-realtime.ts`: Authenticates Socket.IO client connections, refreshes expired access tokens cleanly, joins active workspace rooms, invalidates matching TanStack Query caches (`issues`, `projects`, `comments`, `activities`, `notifications`), and triggers non-intrusive live notification banners.
  - Added a `Live` / `Syncing` status indicator in `TopNav`.
- **Tests**:
  - `apps/api/tests/realtime.test.ts`: End-to-end Socket.IO + Express HTTP integration tests verifying JWT handshake rejection (`UNAUTHORIZED`), unauthorized `workspace:join` denial, live Kanban move broadcasts (`issue:updated` + `kanban:moved`), comment broadcasts, targeted user notifications, and cross-workspace event isolation.
