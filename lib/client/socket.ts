// One Socket.IO connection per browser tab, shared by whichever hook
// (use-host-session / use-participant-session) is mounted. Created
// lazily — nothing connects until a component actually asks for it —
// and typed against the exact same event contract the server uses,
// so a payload typo is a compile error here too, not just server-side.
"use client";

import { io, type Socket } from "socket.io-client";
import type { ClientToServerEvents, ServerToClientEvents } from "@/lib/types/events";

export type AppSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

let socket: AppSocket | null = null;

export function getSocket(): AppSocket {
  if (!socket) {
    // Same origin, same port as the Next.js page — server.ts attaches
    // Socket.IO to the same HTTP server, so no separate URL/port to
    // configure here or in Week 6's deploy.
    socket = io({ autoConnect: true, transports: ["websocket", "polling"] });
  }
  return socket;
}
