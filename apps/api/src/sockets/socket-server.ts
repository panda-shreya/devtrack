import type { Server as HttpServer } from "node:http";
import { SOCKET_EVENTS, type WorkspaceRole } from "@devtrack/shared";
import { Server as SocketIOServer, type Socket } from "socket.io";
import { z } from "zod";
import { logger } from "../config/logger.js";
import type { WorkspaceMembershipResolver } from "../middleware/rbac.js";
import { verifyAccessToken } from "../modules/auth/token-utils.js";
import { SocketIoRealtimeBus, userRoom, workspaceRoom } from "./realtime-bus.js";

const workspaceIdSchema = z.string().uuid();

export interface SocketJoinAck {
  ok: boolean;
  workspaceId?: string;
  role?: WorkspaceRole;
  error?: string;
}

export interface AttachSocketOptions {
  corsOrigins: readonly string[];
  membershipResolver: WorkspaceMembershipResolver;
  realtimeBus?: SocketIoRealtimeBus;
}

export interface AttachedSocketServer {
  io: SocketIOServer;
  realtimeBus: SocketIoRealtimeBus;
  close(): Promise<void>;
}

function extractSocketToken(socket: Socket): string | null {
  const authToken = socket.handshake.auth?.token;
  if (typeof authToken === "string" && authToken.trim().length > 0) {
    return authToken.replace(/^Bearer\s+/i, "").trim();
  }

  const headerAuth = socket.handshake.headers.authorization;
  if (typeof headerAuth === "string" && /^Bearer\s+.+$/i.test(headerAuth)) {
    return headerAuth.replace(/^Bearer\s+/i, "").trim();
  }

  return null;
}

/**
 * Attaches an authenticated Socket.IO server with backend-enforced workspace room authorization.
 */
export function attachSocketServer(
  httpServer: HttpServer,
  options: AttachSocketOptions,
): AttachedSocketServer {
  const allowedOrigins = new Set(options.corsOrigins);
  const io = new SocketIOServer(httpServer, {
    cors: {
      origin(origin, callback) {
        if (!origin || allowedOrigins.has(origin)) {
          callback(null, true);
          return;
        }
        callback(new Error("Origin not allowed by CORS"), false);
      },
      credentials: true,
      methods: ["GET", "POST"],
    },
  });

  const realtimeBus = options.realtimeBus ?? new SocketIoRealtimeBus();
  realtimeBus.attachServer(io);

  // 1. Authenticate every socket handshake via signed JWT access token
  io.use((socket, next) => {
    const token = extractSocketToken(socket);
    if (!token) {
      next(new Error("UNAUTHORIZED"));
      return;
    }

    try {
      const payload = verifyAccessToken(token);
      socket.data.userId = payload.sub;
      socket.data.email = payload.email;
      socket.data.name = payload.name;
      next();
    } catch {
      next(new Error("UNAUTHORIZED"));
    }
  });

  // 2. Join user-private notification channel & enforce RBAC membership before workspace rooms
  io.on("connection", (socket) => {
    const userId = socket.data.userId as string;
    void socket.join(userRoom(userId));

    socket.on(
      SOCKET_EVENTS.WORKSPACE_JOIN,
      async (rawWorkspaceId: unknown, ack?: (response: SocketJoinAck) => void) => {
        const parsed = workspaceIdSchema.safeParse(rawWorkspaceId);
        if (!parsed.success) {
          ack?.({ ok: false, error: "Invalid workspace ID" });
          return;
        }

        const workspaceId = parsed.data;
        try {
          const role = await options.membershipResolver.verifyMembership(workspaceId, userId);
          await socket.join(workspaceRoom(workspaceId));
          ack?.({ ok: true, workspaceId, role });
        } catch {
          logger.warn("Blocked unauthorized Socket.IO workspace join attempt", {
            userId,
            workspaceId,
          });
          ack?.({ ok: false, error: "Forbidden: not a workspace member" });
        }
      },
    );

    socket.on(
      SOCKET_EVENTS.WORKSPACE_LEAVE,
      async (rawWorkspaceId: unknown, ack?: (response: { ok: boolean }) => void) => {
        const parsed = workspaceIdSchema.safeParse(rawWorkspaceId);
        if (!parsed.success) {
          ack?.({ ok: false });
          return;
        }
        await socket.leave(workspaceRoom(parsed.data));
        ack?.({ ok: true });
      },
    );
  });

  return {
    io,
    realtimeBus,
    async close() {
      await new Promise<void>((resolve) => {
        io.close(() => resolve());
      });
    },
  };
}
