/**
 * Evaluate reminder consent gates for QA players (JES-45 helpers only).
 */

import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { neonConfig } from "@neondatabase/serverless";
import { PrismaNeon } from "@prisma/adapter-neon";
import { config as loadEnv } from "dotenv";
import ws from "ws";
import { PrismaClient } from "../generated/client";
import { keys } from "../keys";
import {
  mayDeliverPush,
  playerPushConsentSelect,
  resolvePlayerPushConsent,
} from "../reminder-consent";

const packageRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
loadEnv({ path: join(packageRoot, ".env") });
loadEnv({ path: join(packageRoot, ".env.local"), override: true });

neonConfig.webSocketConstructor = ws;
const database = new PrismaClient({
  adapter: new PrismaNeon({ connectionString: keys().DATABASE_URL }),
});

async function gateFor(name: string): Promise<Record<string, unknown>> {
  const player = await database.player.findFirst({
    where: { name },
    select: {
      name: true,
      ...playerPushConsentSelect,
      subscriptions: { select: { id: true }, take: 1 },
    },
  });
  if (!player) {
    return { name, error: "missing" };
  }

  const decision = resolvePlayerPushConsent(player);
  const hasSubscription = player.subscriptions.length > 0;

  return {
    name: player.name,
    consent: player.reminderConsentState,
    bandKey: decision.bandKey,
    mode: decision.mode,
    offer: decision.offer,
    hasSubscription,
    mayDeliver: hasSubscription && mayDeliverPush(decision),
  };
}

async function main(): Promise<void> {
  const names = [
    "QA Guided OptedIn 12",
    "QA Guided GuardianBlocked 12",
    "QA Guided OptedOut 12",
    "QA Assisted 08",
  ];
  const rows: Record<string, unknown>[] = [];
  for (const name of names) {
    rows.push(await gateFor(name));
  }
  console.log(JSON.stringify(rows, null, 2));
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await database.$disconnect();
  });
