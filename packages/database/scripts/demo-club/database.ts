import { neonConfig } from "@neondatabase/serverless";
import { PrismaNeon } from "@prisma/adapter-neon";
import ws from "ws";
import { PrismaClient } from "../../generated/client";

/**
 * Opens a Prisma client on the given URL. Reads nothing from `.env*` files: the
 * demo scripts take `DATABASE_URL` from the process environment only, so a stray
 * dotenv file can never redirect them.
 */
export function openDatabase(connectionString: string): PrismaClient {
  neonConfig.webSocketConstructor = ws;
  return new PrismaClient({ adapter: new PrismaNeon({ connectionString }) });
}
