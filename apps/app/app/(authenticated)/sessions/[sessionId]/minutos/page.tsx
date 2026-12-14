import { database } from "@repo/database";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactElement } from "react";
import { Header } from "@/components/layouts/header";
import { loadLineupEditorState } from "@/features/minutes/load-lineup-editor";
import { MinutesEditor } from "@/features/minutes/minutes-editor";
import { getCurrentStaffContext } from "@/lib/auth-context";

export const metadata: Metadata = { title: "Minutos | LoadZone" };

type PageProps = { params: Promise<{ sessionId: string }> };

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
  const editor = await loadLineupEditorState(
    session,
    staff.activeTeam.defaultFormation,
    staff.activeTeam.timezone
  );
  return (
    <>
      <Header page="Minutos" pages={["Sesiones", session.title]} />
      <div className="px-4 py-6">
        <MinutesEditor {...editor} />
      </div>
    </>
  );
};

export default MinutesPage;
