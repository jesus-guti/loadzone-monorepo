import { database, determineRiskLevel } from "@repo/database";
import { resolveLoadMinutes } from "@repo/database/session-minutes";
import { meanTrainedRpe } from "@repo/database/trained-rpe";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const STATS_PLAYER_BATCH_SIZE = 100;

export async function GET(request: Request): Promise<NextResponse> {
  const authHeader = request.headers.get("authorization");
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const acuteStart = new Date(today);
    acuteStart.setDate(acuteStart.getDate() - 6);

    const chronicStart = new Date(today);
    chronicStart.setDate(chronicStart.getDate() - 27);

    // Prisma binds and returns PostgreSQL DATE values by their UTC date.
    const todayDate = today.toISOString().slice(0, 10);
    const acuteStartDate = acuteStart.toISOString().slice(0, 10);

    const activeSeasons = await database.season.findMany({
      where: {
        startDate: { lte: today },
        endDate: { gte: today },
      },
      select: {
        id: true,
        teamId: true,
      },
    });

    let processedCount = 0;

    for (const season of activeSeasons) {
      const players = await database.player.findMany({
        where: {
          teamId: season.teamId,
          isArchived: false,
          status: { not: "UNAVAILABLE" },
        },
        select: { id: true },
      });

      for (
        let offset = 0;
        offset < players.length;
        offset += STATS_PLAYER_BATCH_SIZE
      ) {
        const playerIds = players
          .slice(offset, offset + STATS_PLAYER_BATCH_SIZE)
          .map(({ id }) => id);
        const entries = await database.dailyEntry.findMany({
          where: {
            playerId: { in: playerIds },
            date: { gte: chronicStart, lte: today },
          },
          select: {
            playerId: true,
            date: true,
            rpe: true,
            recovery: true,
            duration: true,
            teamSession: {
              select: {
                id: true,
                type: true,
                sharedMinutes: true,
                attendance: {
                  where: { playerId: { in: playerIds } },
                  select: { playerId: true, minutesPlayed: true },
                },
              },
            },
          },
        });

        const entriesByPlayer = new Map<string, typeof entries>();
        const minutesBySession = new Map<string, Map<string, number | null>>();
        for (const entry of entries) {
          const playerEntries = entriesByPlayer.get(entry.playerId) ?? [];
          playerEntries.push(entry);
          entriesByPlayer.set(entry.playerId, playerEntries);

          const session = entry.teamSession;
          if (session !== null && !minutesBySession.has(session.id)) {
            minutesBySession.set(
              session.id,
              new Map(
                session.attendance.map(({ playerId, minutesPlayed }) => [
                  playerId,
                  minutesPlayed,
                ])
              )
            );
          }
        }

        for (const playerId of playerIds) {
          let srpe: number | null = null;
          let acuteLoad = 0;
          let chronicTotal = 0;
          let hasChronicRpe = false;
          let recoveryTotal = 0;
          let recoveryCount = 0;
          const acuteRpes: (number | null)[] = [];

          for (const entry of entriesByPlayer.get(playerId) ?? []) {
            const session = entry.teamSession;
            const minutes = resolveLoadMinutes({
              sessionType: session?.type ?? null,
              minutesPlayed: session
                ? (minutesBySession.get(session.id)?.get(playerId) ?? null)
                : null,
              sharedMinutes: session?.sharedMinutes ?? null,
              checkInDuration: entry.duration,
            });
            const load =
              entry.rpe !== null && minutes !== null
                ? entry.rpe * minutes
                : null;

            if (entry.rpe !== null) {
              hasChronicRpe = true;
              chronicTotal += load ?? 0;
            }

            const entryDate = entry.date.toISOString().slice(0, 10);
            if (entryDate === todayDate) {
              srpe = load;
            }

            if (entryDate >= acuteStartDate) {
              acuteLoad += load ?? 0;
              acuteRpes.push(entry.rpe);
              if (entry.recovery !== null) {
                recoveryTotal += entry.recovery;
                recoveryCount += 1;
              }
            }
          }

          const chronicLoad = hasChronicRpe ? chronicTotal / 4 : null;
          const acwr =
            chronicLoad !== null && chronicLoad > 0
              ? acuteLoad / chronicLoad
              : null;
          const stats = {
            srpe,
            acuteLoad,
            chronicLoad,
            acwr,
            tqrAvg7d: recoveryCount > 0 ? recoveryTotal / recoveryCount : null,
            rpeAvg7d: meanTrainedRpe(acuteRpes),
            riskLevel: determineRiskLevel(acwr),
          };

          await database.playerDailyStats.upsert({
            where: {
              playerId_date: { playerId, date: today },
            },
            create: {
              date: today,
              playerId,
              seasonId: season.id,
              ...stats,
            },
            update: {
              ...stats,
              computedAt: new Date(),
            },
          });

          processedCount += 1;
        }
      }
    }

    return NextResponse.json({
      success: true,
      processed: processedCount,
      seasons: activeSeasons.length,
    });
  } catch (error) {
    console.error("Stats cron error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
