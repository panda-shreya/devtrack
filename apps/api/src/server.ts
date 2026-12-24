import { createServer } from "node:http";
import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { logger } from "./config/logger.js";
import { disconnectPrisma } from "./config/prisma.js";
import { disconnectRedis } from "./config/redis.js";
import { PrismaWorkspaceMembershipResolver } from "./middleware/rbac.js";
import { SocketIoRealtimeBus } from "./sockets/realtime-bus.js";
import { attachSocketServer } from "./sockets/socket-server.js";

const realtimeBus = new SocketIoRealtimeBus();
const app = createApp({ realtimeBus });
const httpServer = createServer(app);
const socketServer = attachSocketServer(httpServer, {
  corsOrigins: env.corsOrigins,
  membershipResolver: new PrismaWorkspaceMembershipResolver(),
  realtimeBus,
});

httpServer.listen(env.PORT, () => {
  logger.info(`API & Socket.IO listening on http://localhost:${env.PORT}`, {
    env: env.NODE_ENV,
    corsOrigins: env.corsOrigins,
  });
});

function shutdown(signal: string): void {
  logger.info(`Received ${signal}, shutting down gracefully`);
  void socketServer
    .close()
    .catch((error: unknown) => {
      logger.error("Error closing Socket.IO server", {
        error: error instanceof Error ? error.message : String(error),
      });
    })
    .finally(() => {
      httpServer.close(() => {
        void Promise.all([disconnectPrisma(), disconnectRedis()])
          .catch((error: unknown) => {
            logger.error("Error disconnecting datastores during shutdown", {
              error: error instanceof Error ? error.message : String(error),
            });
          })
          .finally(() => {
            process.exit(0);
          });
      });
    });
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
