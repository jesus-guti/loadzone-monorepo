import "server-only";

import type { Prisma } from "@repo/database";

type SubscriptionPayload = {
  playerId: string;
  endpoint: string;
  p256dh: string;
  auth: string;
};

export async function subscribePush(
  tx: Prisma.TransactionClient,
  payload: SubscriptionPayload
): Promise<void> {
  await tx.pushSubscription.upsert({
    where: { endpoint: payload.endpoint },
    create: {
      playerId: payload.playerId,
      endpoint: payload.endpoint,
      p256dh: payload.p256dh,
      auth: payload.auth,
    },
    update: {
      playerId: payload.playerId,
      p256dh: payload.p256dh,
      auth: payload.auth,
    },
  });
}

export async function unsubscribePush(
  tx: Prisma.TransactionClient,
  where: Pick<SubscriptionPayload, "endpoint" | "playerId">
): Promise<number> {
  const { count } = await tx.pushSubscription.deleteMany({ where });
  return count;
}
