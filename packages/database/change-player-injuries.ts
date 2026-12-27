import type { Prisma } from "./generated/client";
import { syncPlayerStatusFromInjuries } from "./injury-status";
import { recomputeAndPersistPlayerStreak } from "./recompute-player-streak";

type InjuryTransactionRunner = {
  $transaction<T>(
    work: (tx: Prisma.TransactionClient) => Promise<T>
  ): Promise<T>;
};

export function changePlayerInjuries<T>(
  db: InjuryTransactionRunner,
  player: { readonly id: string; readonly timeZone: string },
  change: (tx: Prisma.TransactionClient) => Promise<T>
): Promise<T> {
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM "Player" WHERE "id" = ${player.id} FOR NO KEY UPDATE`;
    const changed = await change(tx);
    await syncPlayerStatusFromInjuries(tx, player.id, {
      timeZone: player.timeZone,
    });
    await recomputeAndPersistPlayerStreak(tx, player.id);
    return changed;
  });
}
