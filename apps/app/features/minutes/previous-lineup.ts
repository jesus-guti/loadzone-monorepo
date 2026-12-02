import { database } from "@repo/database";
import type { StoredLineup } from "@/features/minutes/derive";

/** Lineup of the Team's last non-cancelled match before `startsAt`. */
export function previousLineup(
  teamId: string,
  startsAt: Date
): Promise<StoredLineup | null> {
  return database.matchLineup.findFirst({
    where: {
      teamSession: {
        teamId,
        type: "MATCH",
        status: { not: "CANCELLED" },
        startsAt: { lt: startsAt },
      },
    },
    orderBy: { teamSession: { startsAt: "desc" } },
    select: {
      formation: true,
      players: { select: { playerId: true, role: true, sortOrder: true } },
    },
  });
}
