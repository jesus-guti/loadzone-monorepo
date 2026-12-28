import { database } from "@repo/database";
import { toCivilDateString } from "@repo/database/recoverable-streak";
import { resolveStorageUrl } from "@repo/storage/shared";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactElement } from "react";
import { kickoffInstant } from "@/features/minutes/changes-window";
import { loadLineupEditorState } from "@/features/minutes/load-lineup-editor";
import { SessionDetailBody } from "@/features/sessions/components/session-detail-body";
import { openingMinutes } from "@/features/sessions/session-duration";
import { getCurrentStaffContext } from "@/lib/auth-context";
import { formatYmd } from "@/lib/wall-clock";

export const metadata: Metadata = {
  title: "Sesión | LoadZone",
};

type PageProps = {
  params: Promise<{ sessionId: string }>;
};

const SessionDetailPage = async ({
  params,
}: PageProps): Promise<ReactElement> => {
  const staffContext = await getCurrentStaffContext();
  if (!staffContext?.activeTeam) {
    notFound();
  }

  const { sessionId } = await params;

  const session = await database.teamSession.findFirst({
    where: {
      id: sessionId,
      teamId: staffContext.activeTeam.id,
    },
    select: {
      id: true,
      title: true,
      description: true,
      location: true,
      notes: true,
      type: true,
      visibility: true,
      status: true,
      startsAt: true,
      endsAt: true,
      durationMinutes: true,
      seriesId: true,
      sharedMinutes: true,
      teamId: true,
      preReminderMinutes: true,
      postReminderMinutes: true,
      physicalTests: { select: { kind: true } },
      externalLoads: {
        where: { provider: "catapult" },
        orderBy: { player: { name: "asc" } },
        select: {
          playerId: true,
          split: true,
          minutesPlayed: true,
          distanceM: true,
          hsrM: true,
          playerLoad: true,
          accelerationsOver3: true,
          hsrZones: true,
          player: { select: { name: true } },
        },
      },
      attendance: {
        select: {
          playerId: true,
          status: true,
          minutesPlayed: true,
        },
      },
      lineup: {
        select: {
          formation: true,
          players: { select: { playerId: true, role: true, sortOrder: true } },
          substitutions: {
            select: { minute: true, playerOutId: true, playerInId: true },
          },
        },
      },
    },
  });

  if (!session) {
    notFound();
  }

  const isMatch = session.type === "MATCH";
  const cancelled = session.status === "CANCELLED";
  const lineup =
    isMatch && !cancelled
      ? await loadLineupEditorState(
          session,
          staffContext.activeTeam.defaultFormation,
          staffContext.activeTeam.timezone
        )
      : null;
  const players =
    isMatch || cancelled
      ? []
      : await database.player.findMany({
          where: { teamId: staffContext.activeTeam.id, isArchived: false },
          select: { id: true, name: true, imageUrl: true },
          orderBy: { name: "asc" },
        });

  const attendanceMap = new Map(
    session.attendance.map((entry) => [entry.playerId, entry])
  );
  const training =
    isMatch || cancelled
      ? null
      : {
          sharedMinutes: session.sharedMinutes,
          openingMinutes: openingMinutes(session),
          startsAt: kickoffInstant(
            session.startsAt,
            staffContext.activeTeam.timezone
          ).toISOString(),
          players: players.map((player) => {
            const existing = attendanceMap.get(player.id);
            return {
              playerId: player.id,
              playerName: player.name,
              imageUrl: resolveStorageUrl(player.imageUrl, "thumb"),
              status: existing?.status ?? "PENDING",
              minutesPlayed: existing?.minutesPlayed ?? null,
            } as const;
          }),
        };

  return (
    <SessionDetailBody
      lineup={lineup}
      session={session}
      tests={{
        kinds: session.physicalTests.map((test) => test.kind),
        date: formatYmd(session.startsAt),
        today: toCivilDateString(
          new Date(),
          staffContext.activeTeam.timezone || "Europe/Madrid"
        ),
      }}
      training={training}
    />
  );
};

export default SessionDetailPage;
