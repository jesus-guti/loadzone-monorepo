import { PencilSimpleIcon } from "@phosphor-icons/react/ssr";
import { database } from "@repo/database";
import { Button } from "@repo/design-system/components/button";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactElement } from "react";
import { Header } from "@/components/layouts/header";
import { kickoffInstant } from "@/features/minutes/changes-window";
import { loadLineupEditorState } from "@/features/minutes/load-lineup-editor";
import { CancelSessionButton, PrintButton } from "@/features/sessions";
import { SessionDetailBody } from "@/features/sessions/components/session-detail-body";
import { openingMinutes } from "@/features/sessions/session-duration";
import { getCurrentStaffContext } from "@/lib/auth-context";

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
  const lineup = isMatch
    ? await loadLineupEditorState(
        session,
        staffContext.activeTeam.defaultFormation,
        staffContext.activeTeam.timezone
      )
    : null;
  const players = isMatch
    ? []
    : await database.player.findMany({
        where: { teamId: staffContext.activeTeam.id, isArchived: false },
        select: { id: true, name: true },
        orderBy: { name: "asc" },
      });

  const attendanceMap = new Map(
    session.attendance.map((entry) => [entry.playerId, entry])
  );
  const training =
    isMatch || session.status === "CANCELLED"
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
              status: existing?.status ?? "PENDING",
              minutesPlayed: existing?.minutesPlayed ?? null,
            } as const;
          }),
        };

  return (
    <>
      <Header page={session.title} pages={["LoadZone", "Sesiones"]}>
        <div className="flex items-center gap-2">
          <PrintButton />
          {session.status !== "CANCELLED" ? (
            <>
              <Button
                render={
                  <Link href={`/sessions/${session.id}/edit`}>
                    <PencilSimpleIcon className="size-4" />
                    <span className="sr-only">Editar sesión</span>
                  </Link>
                }
                size="icon"
                variant="outline"
              />
              <CancelSessionButton sessionId={session.id} />
            </>
          ) : null}
        </div>
      </Header>

      <SessionDetailBody
        lineup={lineup}
        session={session}
        training={training}
      />
    </>
  );
};

export default SessionDetailPage;
