// Custom server: Next.js request handling + a Socket.IO server sharing
// the same underlying HTTP server / port. This replaces `next dev` /
// `next start` for local development and production respectively
// (see package.json). Next.js itself is untouched — every route in
// app/ still works exactly as before; this file only adds the socket
// layer alongside it.
//
// Week 3 step 1: server boots, Socket.IO is attached, and the
// `session:join` event works end to end. Later Week 3 steps add
// poll:launch / poll:close / poll:reveal / vote:cast handlers to
// lib/server/socket-server.ts — this file does not change for those.

import { createServer } from "node:http";
import next from "next";
import { attachSocketServer } from "@/lib/server/socket-server";

const port = Number(process.env.PORT ?? 3000);
const dev = process.env.NODE_ENV !== "production";

const app = next({ dev });
const handle = app.getRequestHandler();

app.prepare().then(() => {
  const httpServer = createServer((req, res) => {
    handle(req, res);
  });

  attachSocketServer(httpServer);

  httpServer.listen(port, () => {
    console.log(`> PulseLive ready on http://localhost:${port} (socket.io attached)`);
  });
});
