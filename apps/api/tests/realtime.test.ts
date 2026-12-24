import { randomUUID } from "node:crypto";
import { createServer, type Server as HttpServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, describe, expect, it } from "@jest/globals";
import {
  SOCKET_EVENTS,
  type RealtimeCommentEvent,
  type RealtimeIssueEvent,
  type RealtimeNotificationEvent,
} from "@devtrack/shared";
import { io as ioc, type Socket as ClientSocket } from "socket.io-client";
import request from "supertest";
import { createApp } from "../src/app.js";
import { issueAccessToken } from "../src/modules/auth/token-utils.js";
import { SocketIoRealtimeBus } from "../src/sockets/realtime-bus.js";
import { attachSocketServer, type AttachedSocketServer } from "../src/sockets/socket-server.js";
import {
  bearerFor,
  InMemoryCommentRepository,
  InMemoryDevTrackStore,
  InMemoryIssueRepository,
  InMemoryNotificationRepository,
  InMemoryProjectRepository,
  InMemoryWorkspaceMembershipResolver,
} from "./helpers/in-memory-repositories.js";

function tokenFor(userId: string): string {
  return issueAccessToken({
    userId,
    email: `${userId}@devtrack.io`,
    name: `User ${userId.slice(0, 6)}`,
  });
}

function waitForEvent<T>(socket: ClientSocket, event: string, timeoutMs = 4000): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Timed out waiting for socket event '${event}'`));
    }, timeoutMs);

    socket.once(event, (payload: T) => {
      clearTimeout(timer);
      resolve(payload);
    });
  });
}

async function connectClient(baseUrl: string, token?: string): Promise<ClientSocket> {
  const client = ioc(baseUrl, {
    ...(token ? { auth: { token } } : {}),
    transports: ["websocket"],
    forceNew: true,
    reconnection: false,
  });

  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Socket connect timeout")), 4000);
    client.once("connect", () => {
      clearTimeout(timer);
      resolve();
    });
    client.once("connect_error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });

  return client;
}

describe("Day 31 — Socket.IO Authenticated Real-Time Collaboration", () => {
  const workspaceA = randomUUID();
  const workspaceB = randomUUID();
  const adminA = randomUUID();
  const devA = randomUUID();
  const outsiderB = randomUUID();

  let store: InMemoryDevTrackStore;
  let httpServer: HttpServer;
  let socketServer: AttachedSocketServer;
  let baseUrl: string;
  let projectAId: string;
  const openSockets: ClientSocket[] = [];

  beforeEach(async () => {
    store = new InMemoryDevTrackStore();
    store.seedWorkspace(workspaceA, [
      { userId: adminA, role: "ADMIN" },
      { userId: devA, role: "DEVELOPER" },
    ]);
    store.seedWorkspace(workspaceB, [{ userId: outsiderB, role: "ADMIN" }]);

    const membershipResolver = new InMemoryWorkspaceMembershipResolver(store);
    const projectRepository = new InMemoryProjectRepository(store);
    const issueRepository = new InMemoryIssueRepository(store);
    const commentRepository = new InMemoryCommentRepository(store);
    const notificationRepository = new InMemoryNotificationRepository(store);
    const realtimeBus = new SocketIoRealtimeBus();

    const app = createApp({
      membershipResolver,
      projectRepository,
      issueRepository,
      commentRepository,
      notificationRepository,
      realtimeBus,
    });

    httpServer = createServer(app);
    socketServer = attachSocketServer(httpServer, {
      corsOrigins: ["http://localhost:3000"],
      membershipResolver,
      realtimeBus,
    });

    await new Promise<void>((resolve) => {
      httpServer.listen(0, "127.0.0.1", () => resolve());
    });

    const address = httpServer.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${address.port}`;

    const projectRes = await request(baseUrl)
      .post(`/api/v1/workspaces/${workspaceA}/projects`)
      .set("Authorization", bearerFor(adminA))
      .send({ name: "Realtime Engine", key: "RT" });
    projectAId = projectRes.body.data.id;
  });

  afterEach(async () => {
    for (const s of openSockets.splice(0, openSockets.length)) {
      s.disconnect();
    }
    await socketServer.close();
    await new Promise<void>((resolve) => httpServer.close(() => resolve()));
  });

  it("rejects unauthenticated handshakes and blocks non-members from joining workspace rooms", async () => {
    await expect(connectClient(baseUrl)).rejects.toThrow("UNAUTHORIZED");
    await expect(connectClient(baseUrl, "invalid.jwt.token")).rejects.toThrow("UNAUTHORIZED");

    const outsiderSocket = await connectClient(baseUrl, tokenFor(outsiderB));
    openSockets.push(outsiderSocket);

    const joinWorkspaceARes = await new Promise<{ ok: boolean; error?: string }>((resolve) => {
      outsiderSocket.emit(
        SOCKET_EVENTS.WORKSPACE_JOIN,
        workspaceA,
        (ack: { ok: boolean; error?: string }) => resolve(ack),
      );
    });

    expect(joinWorkspaceARes.ok).toBe(false);
    expect(joinWorkspaceARes.error).toContain("Forbidden");

    // Joining their own authorized Workspace B succeeds
    const joinWorkspaceBRes = await new Promise<{ ok: boolean; workspaceId?: string }>(
      (resolve) => {
        outsiderSocket.emit(
          SOCKET_EVENTS.WORKSPACE_JOIN,
          workspaceB,
          (ack: { ok: boolean; workspaceId?: string }) => resolve(ack),
        );
      },
    );

    expect(joinWorkspaceBRes.ok).toBe(true);
    expect(joinWorkspaceBRes.workspaceId).toBe(workspaceB);
  });

  it("broadcasts issue, Kanban move, comment, and user notification events strictly to authorized workspace members", async () => {
    const adminSocket = await connectClient(baseUrl, tokenFor(adminA));
    const devSocket = await connectClient(baseUrl, tokenFor(devA));
    const outsiderSocket = await connectClient(baseUrl, tokenFor(outsiderB));
    openSockets.push(adminSocket, devSocket, outsiderSocket);

    await Promise.all([
      new Promise<void>((resolve) =>
        adminSocket.emit(SOCKET_EVENTS.WORKSPACE_JOIN, workspaceA, () => resolve()),
      ),
      new Promise<void>((resolve) =>
        devSocket.emit(SOCKET_EVENTS.WORKSPACE_JOIN, workspaceA, () => resolve()),
      ),
      new Promise<void>((resolve) =>
        outsiderSocket.emit(SOCKET_EVENTS.WORKSPACE_JOIN, workspaceB, () => resolve()),
      ),
    ]);

    const outsiderEvents: string[] = [];
    outsiderSocket.on(SOCKET_EVENTS.ISSUE_CREATED, () => outsiderEvents.push("issue:created"));
    outsiderSocket.on(SOCKET_EVENTS.KANBAN_MOVED, () => outsiderEvents.push("kanban:moved"));
    outsiderSocket.on(SOCKET_EVENTS.COMMENT_CREATED, () => outsiderEvents.push("comment:created"));
    outsiderSocket.on(SOCKET_EVENTS.NOTIFICATION_CREATED, () =>
      outsiderEvents.push("notification:created"),
    );

    // 1. Admin creates issue assigned to devA -> devA receives issue:created + notification:created
    const devCreatedPromise = waitForEvent<RealtimeIssueEvent>(
      devSocket,
      SOCKET_EVENTS.ISSUE_CREATED,
    );
    const devAssignedNotifPromise = waitForEvent<RealtimeNotificationEvent>(
      devSocket,
      SOCKET_EVENTS.NOTIFICATION_CREATED,
    );

    const createRes = await request(baseUrl)
      .post(`/api/v1/workspaces/${workspaceA}/issues`)
      .set("Authorization", bearerFor(adminA))
      .send({
        projectId: projectAId,
        title: "Broadcast Kanban updates in real time",
        type: "FEATURE",
        status: "TODO",
        assigneeId: devA,
      });
    expect(createRes.status).toBe(201);
    const issueId = createRes.body.data.id as string;
    const issueKey = createRes.body.data.key as string;

    const createdEvt = await devCreatedPromise;
    expect(createdEvt.issueId).toBe(issueId);
    expect(createdEvt.workspaceId).toBe(workspaceA);

    const assignNotif = await devAssignedNotifPromise;
    expect(assignNotif.type).toBe("ISSUE_ASSIGNED");
    expect(assignNotif.issueKey).toBe(issueKey);

    // 2. Developer moves card on Kanban board -> Admin receives issue:updated, kanban:moved & status notification
    const adminUpdatedPromise = waitForEvent<RealtimeIssueEvent>(
      adminSocket,
      SOCKET_EVENTS.ISSUE_UPDATED,
    );
    const adminKanbanPromise = waitForEvent<RealtimeIssueEvent>(
      adminSocket,
      SOCKET_EVENTS.KANBAN_MOVED,
    );
    const adminStatusNotifPromise = waitForEvent<RealtimeNotificationEvent>(
      adminSocket,
      SOCKET_EVENTS.NOTIFICATION_CREATED,
    );

    const moveRes = await request(baseUrl)
      .patch(`/api/v1/workspaces/${workspaceA}/issues/${issueId}`)
      .set("Authorization", bearerFor(devA))
      .send({ status: "IN_PROGRESS", position: 500 });
    expect(moveRes.status).toBe(200);

    const [updatedEvt, kanbanEvt, statusNotif] = await Promise.all([
      adminUpdatedPromise,
      adminKanbanPromise,
      adminStatusNotifPromise,
    ]);
    expect(updatedEvt.status).toBe("IN_PROGRESS");
    expect(kanbanEvt.previousStatus).toBe("TODO");
    expect(kanbanEvt.position).toBe(500);
    expect(statusNotif.type).toBe("ISSUE_STATUS_CHANGED");

    // 3. Admin adds comment -> devA receives comment:created + COMMENT_ADDED notification
    const devCommentPromise = waitForEvent<RealtimeCommentEvent>(
      devSocket,
      SOCKET_EVENTS.COMMENT_CREATED,
    );
    const devCommentNotifPromise = waitForEvent<RealtimeNotificationEvent>(
      devSocket,
      SOCKET_EVENTS.NOTIFICATION_CREATED,
    );

    const commentRes = await request(baseUrl)
      .post(`/api/v1/workspaces/${workspaceA}/issues/${issueId}/comments`)
      .set("Authorization", bearerFor(adminA))
      .send({ body: "Verified live WebSocket delivery!" });
    expect(commentRes.status).toBe(201);

    const [commentEvt, commentNotif] = await Promise.all([
      devCommentPromise,
      devCommentNotifPromise,
    ]);
    expect(commentEvt.issueKey).toBe(issueKey);
    expect(commentNotif.type).toBe("COMMENT_ADDED");

    // Allow a brief tick to verify zero cross-workspace leaks hit outsiderSocket
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(outsiderEvents).toEqual([]);
  });
});
