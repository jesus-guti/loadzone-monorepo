import { database } from "@repo/database";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactElement } from "react";
import { Header } from "@/components/layouts/header";
import { matchLineupStart, type StoredLineup } from "@/features/minutes/derive";
import { MinutesEditor } from "@/features/minutes/minutes-editor";
import { getCurrentStaffContext } from "@/lib/auth-context";

export const metadata: Metadata = { title: "Minutos | LoadZone" };

type PageProps = { params: Promise<{ sessionId: string }> };

async function previousLineup(
  teamId: string,
  startsAt: Date
): Promise<StoredLineup | null> {
  return database.matchLineup.findFirst({
    where: {
      teamSession: {
        teamId,
        type: "MATCH",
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

const MinutesPage = async ({ params }: PageProps): Promise<ReactElement> => {
  const { sessionId } = await params;
  const staff = await getCurrentStaffContext();
  if (!staff?.activeTeam) {
    notFound();
  }
  const session = await database.teamSession.findFirst({
    where: {
      id: sessionId,
      teamId: staff.activeTeam.id,
    },
    select: {
      id: true,
      title: true,
      type: true,
      startsAt: true,
      sharedMinutes: true,
      teamId: true,
      lineup: {
        select: {
          formation: true,
          extraTime: true,
          stoppageFirst: true,
          stoppageSecond: true,
          stoppageExtraFirst: true,
          stoppageExtraSecond: true,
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
  // Archived players of a saved lineup stay listed so it is shown whole.
  const savedIds =
    session.lineup?.players.map((player) => player.playerId) ?? [];
  const players = await database.player.findMany({
    where: {
      teamId: session.teamId,
      OR: [{ isArchived: false }, { id: { in: savedIds } }],
    },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });
  const previous =
    session.type === "MATCH" && !session.lineup
      ? await previousLineup(session.teamId, session.startsAt)
      : null;
  const start = matchLineupStart({
    saved: session.lineup,
    previous,
    teamDefault: staff.activeTeam.defaultFormation,
  });
  return (
    <>
      <Header page="Minutos" pages={["Sesiones", session.title]} />
      <div className="px-4 py-6">
        <MinutesEditor
          initialBench={start.benchIds}
          initialExtraTime={session.lineup?.extraTime ?? false}
          initialFormation={start.formation}
          initialStarters={start.starterIds}
          initialStoppage={[
            session.lineup?.stoppageFirst ?? 0,
            session.lineup?.stoppageSecond ?? 0,
            session.lineup?.stoppageExtraFirst ?? 0,
            session.lineup?.stoppageExtraSecond ?? 0,
          ]}
          initialSubs={(session.lineup?.substitutions ?? []).map((change) => ({
            minute: change.minute,
            playerOutId: change.playerOutId,
            playerInId: change.playerInId,
          }))}
          isMatch={session.type === "MATCH"}
          players={players}
          promptHour={staff.activeTeam.minutesPromptHour ?? 20}
          sessionId={session.id}
          sharedMinutes={session.sharedMinutes}
        />
      </div>
    </>
  );
};

export default MinutesPage;
