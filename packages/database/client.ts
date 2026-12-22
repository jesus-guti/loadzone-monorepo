/**
 * Thin database entry: Neón-backed Prisma singleton plus generated types and risk helpers.
 * Product bootstrap (upserts, seeds) lives under `@repo/database/bootstrap`; import it only where intentional.
 */
import "server-only";

import { neonConfig } from "@neondatabase/serverless";
import { PrismaNeon } from "@prisma/adapter-neon";
import ws from "ws";
import { PrismaClient } from "./generated/client";
import { keys } from "./keys";

const globalForPrisma: typeof globalThis & { prisma?: PrismaClient } =
  globalThis;

neonConfig.webSocketConstructor = ws;

const adapter = new PrismaNeon({ connectionString: keys().DATABASE_URL });

export const database = globalForPrisma.prisma ?? new PrismaClient({ adapter });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = database;
}

export * from "./generated/client";
export * from "./risk";
