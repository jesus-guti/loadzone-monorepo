import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { LineupEditorState } from "@/features/minutes/load-lineup-editor";
import {
  SessionDetailBody,
  type SessionDetailModel,
} from "@/features/sessions/components/session-detail-body";

vi.mock("@/features/minutes/actions", () => ({
  saveMatchLineup: vi.fn(),
  saveSharedMinutes: vi.fn(),
}));

vi.mock("@/features/sessions/actions/session-actions", () => ({
  setAttendance: vi.fn(),
}));

afterEach(() => {
  cleanup();
});

const EXERCISES_RE = /ejercicios/i;
const CAMPO_1_RE = /Campo 1/;
const startsAt = new Date("2026-12-13T18:00:00");
const endsAt = new Date("2026-12-13T19:35:00");

function session(type: SessionDetailModel["type"]): SessionDetailModel {
  return {
    id: "session-1",
    title: type === "MATCH" ? "Partido" : "Entrenamiento MD-1",
    description: null,
    location: "Campo 1",
    notes: null,
    type,
    status: "SCHEDULED",
    startsAt,
    endsAt,
    seriesId: null,
    preReminderMinutes: 60,
    postReminderMinutes: 30,
  };
}

const lineup: LineupEditorState = {
  sessionId: "session-1",
  isMatch: true,
  sharedMinutes: null,
  players: [{ id: "p1", name: "Ana García", imageUrl: null }],
  initialFormation: "F_4_3_3",
  initialStarters: ["p1"],
  initialBench: [],
  initialSubs: [],
  startsAt: "2020-01-01T12:00:00.000Z",
  timeZone: "Europe/Madrid",
};

const attendance = [
  {
    playerId: "p1",
    playerName: "Ana García",
    status: "PENDING" as const,
    minutesPlayed: null,
    startedMinute: null,
  },
];

describe("session detail body", () => {
  it("opens a match on the lineup and hides the attendance card", () => {
    render(
      <SessionDetailBody
        attendanceRows={attendance}
        lineup={lineup}
        session={session("MATCH")}
      />
    );

    expect(screen.queryByText("Alineación y minutos")).toBeNull();
    expect(screen.queryByText("Asistencia")).toBeNull();
    expect(screen.queryByRole("columnheader", { name: "Jugador" })).toBeNull();
    expect(
      screen.getByRole("button", { name: "Guardar alineación" })
    ).toBeTruthy();
    expect(screen.getByText(CAMPO_1_RE)).toBeTruthy();
  });

  it("keeps the attendance card on a training", () => {
    render(
      <SessionDetailBody
        attendanceRows={attendance}
        lineup={null}
        session={session("TRAINING")}
      />
    );

    expect(screen.getByText("Asistencia")).toBeTruthy();
    expect(screen.queryByText(EXERCISES_RE)).toBeNull();
    expect(screen.getAllByText("Ana García").length).toBeGreaterThan(0);
    expect(
      screen.getByRole("link", { name: "Minutos de la sesión" })
    ).toBeTruthy();
    expect(screen.queryByText("Alineación y minutos")).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Guardar alineación" })
    ).toBeNull();
  });

  it("shows the short description under the title when it exists", () => {
    render(
      <SessionDetailBody
        attendanceRows={attendance}
        lineup={null}
        session={{
          ...session("TRAINING"),
          description: "Activación y rondos.",
        }}
      />
    );

    expect(screen.getByText("Activación y rondos.")).toBeTruthy();
  });
});
