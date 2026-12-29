import { database } from "@repo/database";
import { toCivilDateString } from "@repo/database/recoverable-streak";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactElement } from "react";
import { kickoffInstant } from "@/features/minutes/changes-window";
import { loadLineupEditorState } from "@/features/minutes/load-lineup-editor";
import {
  loadSessionTestSheets,
  loadSquad,
} from "@/features/physical-tests/queries";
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
  if (!(staffContext?.activeTeam && staffContext.club)) {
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
  const testKinds = session.physicalTests.map((test) => test.kind);
  const squad =
    cancelled || (isMatch && testKinds.length === 0)
      ? []
      : await loadSquad(staffContext.activeTeam.id);
  const testDate = formatYmd(session.startsAt);
  const today = toCivilDateString(
    new Date(),
    staffContext.activeTeam.timezone || "Europe/Madrid"
  );
  const testSheets =
    testDate > today
      ? null
      : await loadSessionTestSheets({
          players: squad,
          kinds: cancelled ? [] : testKinds,
          date: testDate,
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
          players: squad.map((player) => {
            const existing = attendanceMap.get(player.id);
            return {
              playerId: player.id,
              playerName: player.name,
              imageUrl: player.imageUrl,
              status: existing?.status ?? "PENDING",
              minutesPlayed: existing?.minutesPlayed ?? null,
            } as const;
          }),
        };

  const heading = {
    club: staffContext.club.name,
    team: staffContext.activeTeam.name,
    crestUrl: staffContext.activeTeam.logoUrl ?? staffContext.club.logoUrl,
    title: session.title,
    location: session.location,
  };

  return (
    <SessionDetailBody
      lineup={lineup === null ? null : { ...lineup, heading }}
      session={session}
      tests={{ kinds: testKinds, sheets: testSheets, date: testDate }}
      training={training}
    />
  );
};

export default SessionDetailPage;
