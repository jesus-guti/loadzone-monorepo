import "server-only";

import { database } from "@repo/database";
import {
  addCivilDays,
  civilDateToUtcMidnight,
  toCivilDateString,
} from "@repo/database/recoverable-streak";
import {
  type SeasonMatchMinuteRow,
  totalMatchMinutesByPlayer,
} from "./total-match-minutes";

type SeasonDates = {
  readonly startDate: Date;
  readonly endDate: Date;
};

/** One attendance read for the team. `totalMatchMinutesByPlayer` decides which rows count. */
export async function loadTotalMatchMinutes(input: {
  readonly teamId: string;
  readonly playerIds: readonly string[];
  readonly season: SeasonDates | null;
  readonly timeZone: string;
}): Promise<Readonly<Record<string, number>>> {
  if (input.season === null || input.playerIds.length === 0) {
    return totalMatchMinutesByPlayer(input.playerIds, [], null);
  }

  const startDate = toCivilDateString(input.season.startDate, "UTC");
  const endDate = toCivilDateString(input.season.endDate, "UTC");
  const windowStart = civilDateToUtcMidnight(addCivilDays(startDate, -1));
  const windowEnd = civilDateToUtcMidnight(addCivilDays(endDate, 2));

  const attendance = await database.sessionAttendance.findMany({
    where: {
      player: { teamId: input.teamId, isArchived: false },
      teamSession: {
        teamId: input.teamId,
        startsAt: { gte: windowStart, lt: windowEnd },
      },
    },
    select: {
      playerId: true,
      minutesPlayed: true,
      teamSession: {
        select: { type: true, status: true, startsAt: true },
      },
    },
  });

  const rows: SeasonMatchMinuteRow[] = attendance.map((entry) => ({
    playerId: entry.playerId,
    minutesPlayed: entry.minutesPlayed,
    sessionType: entry.teamSession.type,
    sessionStatus: entry.teamSession.status,
    startsAt: entry.teamSession.startsAt,
  }));

  return totalMatchMinutesByPlayer(input.playerIds, rows, {
    startDate,
    endDate,
    timeZone: input.timeZone,
  });
}
