import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { MatchLineupEditorProps } from "@/features/minutes/match-lineup-editor";
import type { SessionTests } from "@/features/physical-tests/session-tests-section";
import {
  SessionDetailBody,
  type SessionDetailModel,
} from "@/features/sessions/components/session-detail-body";
import type { TrainingRecord } from "@/features/sessions/components/training-record-form";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

vi.mock("@/features/physical-tests/actions", () => ({
  savePhysicalTestResult: vi.fn(),
  setSessionTest: vi.fn(),
}));

vi.mock("@/features/minutes/actions", () => ({
  saveMatchLineup: vi.fn(),
}));

vi.mock("@/features/sessions/actions/catapult-actions", () => ({
  previewCatapult: vi.fn(),
  importCatapult: vi.fn(),
}));

vi.mock("@/features/sessions/actions/session-actions", () => ({
  cancelSession: vi.fn(),
  deleteSession: vi.fn(),
  saveTrainingRecord: vi.fn(),
}));

afterEach(() => {
  cleanup();
});

const EXERCISES_RE = /ejercicios/i;
const CAMPO_1_RE = /19:35 · Campo 1/;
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
    sharedMinutes: null,
    externalLoads: [],
  };
}

const lineup: MatchLineupEditorProps = {
  heading: {
    club: "Club Norte",
    team: "Juvenil A",
    crestUrl: null,
    title: "Partido",
    location: "Campo 1",
  },
  sessionId: "session-1",
  players: [{ id: "p1", name: "Ana García", imageUrl: null }],
  initialFormation: "F_4_3_3",
  initialStarters: ["p1"],
  initialBench: [],
  initialSubs: [],
  startsAt: "2020-01-01T12:00:00.000Z",
  timeZone: "Europe/Madrid",
};

const noTests: SessionTests = {
  kinds: [],
  sheets: [],
  date: "2026-12-13",
};

const cmj: SessionTests = {
  ...noTests,
  kinds: ["CMJ"],
  sheets: [
    {
      kind: "CMJ",
      rows: [
        {
          playerId: "p1",
          name: "Ana García",
          imageUrl: null,
          attempts: [],
          previous: null,
        },
      ],
    },
  ],
};

const CMJ_FIELD = "CMJ de Ana García, intento 1";

function sectionTitles() {
  return screen
    .queryAllByRole("heading", { level: 3 })
    .map((heading) => heading.textContent);
}

const training: TrainingRecord = {
  sharedMinutes: null,
  openingMinutes: 95,
  startsAt: "2026-12-13T17:00:00.000Z",
  players: [
    {
      playerId: "p1",
      playerName: "Ana García",
      imageUrl: null,
      status: "PENDING",
      minutesPlayed: null,
    },
  ],
};

describe("session detail body", () => {
  it("opens a match on the lineup without a training record", () => {
    render(
      <SessionDetailBody
        lineup={lineup}
        session={session("MATCH")}
        tests={noTests}
        training={null}
      />
    );

    expect(screen.queryByText("Minutos del equipo")).toBeNull();
    expect(screen.queryByText("Jugadores")).toBeNull();
    expect(
      screen.getByRole("button", { name: "Guardar alineación" })
    ).toBeTruthy();
    expect(screen.getByText(CAMPO_1_RE)).toBeTruthy();
  });

  it("shows one training record on a training", () => {
    render(
      <SessionDetailBody
        lineup={null}
        session={session("TRAINING")}
        tests={noTests}
        training={training}
      />
    );

    expect(screen.getByText("Minutos del equipo")).toBeTruthy();
    expect(screen.queryByText(EXERCISES_RE)).toBeNull();
    expect(screen.getByText("Ana García")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Guardar" })).toHaveLength(1);
    expect(
      screen.queryByRole("button", { name: "Guardar alineación" })
    ).toBeNull();
  });

  it("shows the short description under the title when it exists", () => {
    render(
      <SessionDetailBody
        lineup={null}
        session={{
          ...session("TRAINING"),
          description: "Activación y rondos.",
        }}
        tests={noTests}
        training={training}
      />
    );

    expect(screen.getByText("Activación y rondos.")).toBeTruthy();
  });

  it("links to the editor and keeps reminders on one line", () => {
    render(
      <SessionDetailBody
        lineup={null}
        session={session("TRAINING")}
        tests={noTests}
        training={training}
      />
    );

    expect(
      screen.getByRole("heading", { name: "Entrenamiento MD-1" })
    ).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Editar sesión" }).getAttribute("href")
    ).toBe("/sessions/session-1/edit");
    expect(
      screen.getByText("Recordatorios: pre 60 min · post 30 min")
    ).toBeTruthy();
  });

  it("is read only once cancelled", () => {
    render(
      <SessionDetailBody
        lineup={null}
        session={{ ...session("TRAINING"), status: "CANCELLED" }}
        tests={noTests}
        training={null}
      />
    );

    expect(screen.getByText("Sesión cancelada: solo lectura.")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Editar sesión" })).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Cancelar sesión" })
    ).toBeNull();
    expect(screen.queryByRole("button", { name: "Guardar" })).toBeNull();
    expect(screen.queryByRole("button", { name: "CMJ" })).toBeNull();
  });

  it("shows attendance and then tests, with fields from the session's day on", () => {
    const view = (tests: SessionTests) => (
      <SessionDetailBody
        lineup={null}
        session={session("TRAINING")}
        tests={tests}
        training={training}
      />
    );
    const { rerender } = render(view(cmj));

    expect(sectionTitles()).toEqual(["Asistencia", "Test"]);
    expect(
      screen.getByRole("button", { name: "CMJ" }).getAttribute("aria-pressed")
    ).toBe("true");
    expect(
      screen.getByRole("button", { name: "Peso" }).getAttribute("aria-pressed")
    ).toBe("false");
    screen.getByRole("textbox", { name: CMJ_FIELD });

    rerender(view({ ...cmj, sheets: null }));
    expect(sectionTitles()).toEqual(["Asistencia", "Test"]);
    expect(screen.queryByRole("textbox", { name: CMJ_FIELD })).toBeNull();
  });

  it.each([
    ["MATCH", lineup, null],
    ["TRAINING", null, training],
  ] as const)("offers the Catapult import on a %s", (type, matchLineup, record) => {
    render(
      <SessionDetailBody
        lineup={matchLineup}
        session={session(type)}
        tests={noTests}
        training={record}
      />
    );

    expect(screen.getByRole("heading", { name: "Carga externa" })).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Importar Catapult" })
    ).toBeTruthy();
  });

  it("hides the external load of a cancelled session with no import", () => {
    render(
      <SessionDetailBody
        lineup={null}
        session={{ ...session("TRAINING"), status: "CANCELLED" }}
        tests={noTests}
        training={null}
      />
    );

    expect(screen.queryByRole("heading", { name: "Carga externa" })).toBeNull();
  });

  it("does not offer tests on a match", () => {
    render(
      <SessionDetailBody
        lineup={lineup}
        session={session("MATCH")}
        tests={noTests}
        training={null}
      />
    );

    expect(sectionTitles()).toEqual([]);
    expect(screen.queryByRole("button", { name: "CMJ" })).toBeNull();
  });

  it("puts a match's marked tests after its lineup", () => {
    render(
      <SessionDetailBody
        lineup={lineup}
        session={session("MATCH")}
        tests={cmj}
        training={null}
      />
    );

    expect(sectionTitles()).toEqual(["Test"]);
    expect(
      screen
        .getByRole("button", { name: "Guardar alineación" })
        .compareDocumentPosition(screen.getByRole("button", { name: "Test" }))
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });
});
