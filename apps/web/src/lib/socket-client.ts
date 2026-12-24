import { io, type Socket } from "socket.io-client";

const DEFAULT_SOCKET_URL = process.env.NEXT_PUBLIC_SOCKET_URL ?? "http://localhost:4000";

export function resolveSocketUrl(): string {
  return DEFAULT_SOCKET_URL.replace(/\/+$/, "");
}

export function createDevTrackSocket(accessToken: string): Socket {
  return io(resolveSocketUrl(), {
    auth: { token: accessToken },
    withCredentials: true,
    transports: ["websocket", "polling"],
    reconnection: true,
    reconnectionAttempts: 8,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 8000,
  });
}
