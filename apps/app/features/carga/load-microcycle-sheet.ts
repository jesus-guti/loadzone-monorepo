import "server-only";

import { database } from "@repo/database";
import {
  civilDateToUtcMidnight,
  toCivilDateString,
} from "@repo/database/recoverable-streak";
import {
  type PlayerSessionMinutes,
  playerDayMinutes,
  teamDayMinutes,
} from "@/features/minutes/derive";
import { buildMicrocycleSheet, type MicrocycleSheet } from "./microcycles";

export async function loadMicrocycleSheet(
  teamId: string,
  seasonId: string,
  timeZone: string
): Promise<MicrocycleSheet | null> {
  const season = await database.season.findFirst({
    where: { id: seasonId, teamId },
    select: { startDate: true, endDate: true },
  });
  if (!season) {
    return null;
  }

  const seasonStart = toCivilDateString(season.startDate, "UTC");
  const seasonEnd = toCivilDateString(season.endDate, "UTC");
  const queryStart = civilDateToUtcMidnight(seasonStart);
  queryStart.setUTCDate(queryStart.getUTCDate() - 7);
  const queryEnd = civilDateToUtcMidnight(seasonEnd);
  queryEnd.setUTCDate(queryEnd.getUTCDate() + 2);

  const [players, sessions, entries] = await Promise.all([
    database.player.findMany({
      where: { teamId, isArchived: false },
      orderBy: { name: "asc" },
      select: { id: true, name: true, shirtNumber: true },
    }),
    database.teamSession.findMany({
      where: {
        teamId,
        status: { not: "CANCELLED" },
        startsAt: { gte: queryStart, lt: queryEnd },
      },
      select: {
        type: true,
        startsAt: true,
        sharedMinutes: true,
        attendance: { select: { playerId: true, minutesPlayed: true } },
      },
    }),
    database.dailyEntry.findMany({
      where: {
        seasonId,
        rpe: { not: null },
        date: {
          gte: queryStart,
          lte: queryEnd,
        },
      },
      select: { playerId: true, date: true, rpe: true, duration: true },
    }),
  ]);

  const matchDates: string[] = [];
  const sessionDates: string[] = [];
  const sessionsByDate = new Map<string, PlayerSessionMinutes[]>();
  for (const session of sessions) {
    const date = toCivilDateString(session.startsAt, timeZone);
    sessionDates.push(date);
    if (session.type === "MATCH") {
      matchDates.push(date);
    }
    const bucket = sessionsByDate.get(date) ?? [];
    bucket.push(session);
    sessionsByDate.set(date, bucket);
  }

  const minutesByDate: Record<string, number> = {};
  for (const [date, daySessions] of sessionsByDate) {
    minutesByDate[date] = teamDayMinutes(daySessions);
  }

  const rpeByPlayer = new Map<string, Record<string, number>>();
  const minutesByPlayer = new Map<string, Record<string, number>>();
  for (const entry of entries) {
    if (entry.rpe === null) {
      continue;
    }
    const date = toCivilDateString(entry.date, "UTC");
    const rpe = rpeByPlayer.get(entry.playerId) ?? {};
    rpe[date] = entry.rpe;
    rpeByPlayer.set(entry.playerId, rpe);

    const daySessions = sessionsByDate.get(date);
    const ownMinutes = daySessions
      ? playerDayMinutes(daySessions, entry.playerId)
      : entry.duration;
    if (ownMinutes !== null) {
      const minutes = minutesByPlayer.get(entry.playerId) ?? {};
      minutes[date] = ownMinutes;
      minutesByPlayer.set(entry.playerId, minutes);
    }
  }

  return buildMicrocycleSheet({
    seasonStart,
    seasonEnd,
    matchDates,
    sessionDates,
    minutesByDate,
    players: players.map((player) => ({
      id: player.id,
      name: player.name,
      shirtNumber: player.shirtNumber,
      rpeByDate: rpeByPlayer.get(player.id) ?? {},
      minutesByDate: minutesByPlayer.get(player.id),
    })),
  });
}
