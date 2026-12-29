import { notFound } from "next/navigation";
import type { ReactElement } from "react";
import { MatchLineupEditor } from "@/features/minutes/match-lineup-editor";

const STARTER_IDS: readonly string[] = [
  "p0",
  "p1",
  "p2",
  "p3",
  "p4",
  "p5",
  "p6",
  "p7",
  "p8",
  "p9",
];

export default function LineupDragFixturePage(): ReactElement {
  if (process.env.LINEUP_DRAG_FIXTURE !== "1") {
    notFound();
  }
  return (
    <MatchLineupEditor
      heading={{
        club: "Club Fixture",
        team: "Equipo Fixture",
        crestUrl: null,
        title: "Partido de prueba",
        location: null,
      }}
      initialBench={["bench-1"]}
      initialFormation="F_4_4_2"
      initialStarters={STARTER_IDS}
      initialSubs={[]}
      now={new Date("2026-12-13T16:00:00.000Z")}
      players={[
        ...STARTER_IDS.map((id, index) => ({
          id,
          imageUrl: null,
          name: `Titular ${index}`,
        })),
        { id: "bench-1", imageUrl: null, name: "Suplente Uno" },
        { id: "fuera-1", imageUrl: null, name: "Reserva Dos" },
      ]}
      sessionId="lineup-drag-fixture"
      startsAt="2026-12-13T17:00:00.000Z"
      timeZone="Europe/Madrid"
    />
  );
}
