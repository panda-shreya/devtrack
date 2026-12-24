import { PrismaClient } from "@prisma/client";
import { env } from "./env.js";

const globalForPrisma = globalThis as { devtrackPrisma?: PrismaClient };

/**
 * Returns a lazily instantiated PrismaClient singleton.
 * Lazy construction prevents eager DB initialization when unit tests import app modules.
 */
export function getPrismaClient(): PrismaClient {
  if (globalForPrisma.devtrackPrisma) {
    return globalForPrisma.devtrackPrisma;
  }

  const client = new PrismaClient({
    log: env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

  globalForPrisma.devtrackPrisma = client;

  return client;
}

export async function disconnectPrisma(): Promise<void> {
  if (globalForPrisma.devtrackPrisma) {
    await globalForPrisma.devtrackPrisma.$disconnect();
    delete globalForPrisma.devtrackPrisma;
  }
}
