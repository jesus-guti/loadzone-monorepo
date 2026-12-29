import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { saveTrainingRecord } from "../actions/session-actions";
import {
  type TrainingRecord,
  TrainingRecordForm,
} from "./training-record-form";

vi.mock("../actions/session-actions", () => ({
  saveTrainingRecord: vi.fn(),
}));

const save = vi.mocked(saveTrainingRecord);

const TEAM = "Minutos del equipo";
const ANA = "Minutos de Ana García";
const INVALID_TEAM = "Escribe entre 1 y 300 minutos.";

const record: TrainingRecord = {
  sharedMinutes: null,
  openingMinutes: 80,
  startsAt: "2020-01-01T17:00:00.000Z",
  players: [
    {
      playerId: "ana",
      playerName: "Ana García",
      imageUrl: null,
      status: "PRESENT",
      minutesPlayed: null,
    },
    {
      playerId: "luis",
      playerName: "Luis Pérez",
      imageUrl: null,
      status: "PRESENT",
      minutesPlayed: null,
    },
  ],
};

beforeEach(() => {
  save.mockResolvedValue({ success: true });
});

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

function show(overrides: Partial<TrainingRecord> = {}): void {
  render(
    <TrainingRecordForm
      record={{ ...record, ...overrides }}
      sessionId="session-1"
    />
  );
}

function type(label: string, value: string): void {
  fireEvent.change(screen.getByRole("textbox", { name: label }), {
    target: { value },
  });
}

function press(name: string): void {
  fireEvent.click(screen.getByRole("button", { name }));
}

async function sent(): Promise<
  Parameters<typeof saveTrainingRecord>[0] | undefined
> {
  press("Guardar");
  await waitFor(() => expect(save).toHaveBeenCalled());
  return save.mock.lastCall?.[0];
}

const bothPresent = [
  { playerId: "ana", status: "PRESENT", minutesPlayed: null },
  { playerId: "luis", status: "PRESENT", minutesPlayed: null },
];

describe("TrainingRecordForm", () => {
  it("saves the exact typed team minutes", async () => {
    show();
    type(TEAM, "63");

    expect(await sent()).toEqual({
      sessionId: "session-1",
      sharedMinutes: 63,
      players: bothPresent,
    });
  });

  it.each([
    ["Quitar 5 minutos", "58"],
    ["Quitar 1 minuto", "62"],
    ["Añadir 1 minuto", "64"],
    ["Añadir 5 minutos", "68"],
  ])("%s steps from 63 to %s", (button, expected) => {
    show({ openingMinutes: 63 });
    press(`${button}: ${TEAM}`);

    expect(screen.getByRole("textbox", { name: TEAM })).toHaveProperty(
      "value",
      expected
    );
  });

  it("keeps only digits and blocks the save while blank", () => {
    show();
    type(TEAM, "6a3");
    expect(screen.getByRole("textbox", { name: TEAM })).toHaveProperty(
      "value",
      "63"
    );

    type(TEAM, "");

    expect(screen.getByText(INVALID_TEAM)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Guardar" })).toHaveProperty(
      "disabled",
      true
    );
  });

  it("shows an error instead of clamping a typed value", () => {
    show();
    type(TEAM, "301");

    expect(screen.getByRole("textbox", { name: TEAM })).toHaveProperty(
      "value",
      "301"
    );
    expect(screen.getByText(INVALID_TEAM)).toBeTruthy();

    type(TEAM, "80");
    type(ANA, "301");

    expect(screen.getByText("Escribe entre 0 y 300 minutos.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Guardar" })).toHaveProperty(
      "disabled",
      true
    );
  });

  it("keeps unsaved minutes while attendance is collapsed", async () => {
    show();
    type(ANA, "45");

    press("Asistencia");
    expect(screen.queryByRole("textbox", { name: ANA })).toBeNull();
    press("Asistencia");

    expect(screen.getByRole("textbox", { name: ANA })).toHaveProperty(
      "value",
      "45"
    );
    expect((await sent())?.players[0]).toEqual({
      playerId: "ana",
      status: "PRESENT",
      minutesPlayed: 45,
    });
  });

  it("sends one player's exception and null for the others", async () => {
    show();
    type(ANA, "45");

    expect((await sent())?.players).toEqual([
      { playerId: "ana", status: "PRESENT", minutesPlayed: 45 },
      { playerId: "luis", status: "PRESENT", minutesPlayed: null },
    ]);
  });

  it("sends a value equal to the team minutes as null", async () => {
    show();
    press(`Quitar 5 minutos: ${ANA}`);
    press(`Añadir 5 minutos: ${ANA}`);

    expect((await sent())?.players).toEqual(bothPresent);
  });

  it("shows the player's name when the photo is tapped", async () => {
    show();
    press("Ana García");

    expect((await screen.findByRole("dialog")).textContent).toBe("Ana García");
  });

  it("clears an exception back to the team minutes", async () => {
    show({
      players: [{ ...record.players[0], minutesPlayed: 45 }, record.players[1]],
    });
    type(ANA, "");

    expect((await sent())?.players).toEqual(bothPresent);
  });

  it("hides the minutes of an absent player and sends null", async () => {
    show({
      players: [{ ...record.players[0], minutesPlayed: 45 }, record.players[1]],
    });
    fireEvent.click(
      screen.getByRole("combobox", { name: "Estado de Ana García" })
    );
    const option = await screen.findByRole("option", { name: "Ausente" });
    fireEvent.pointerDown(option, { pointerType: "mouse" });
    fireEvent.click(option);
    await waitFor(() =>
      expect(screen.queryByRole("textbox", { name: ANA })).toBeNull()
    );

    expect((await sent())?.players).toEqual([
      { playerId: "ana", status: "ABSENT", minutesPlayed: null },
      { playerId: "luis", status: "PRESENT", minutesPlayed: null },
    ]);
  });

  it("does not log untouched team minutes before the start", async () => {
    show({ startsAt: "2999-01-01T17:00:00.000Z" });

    expect((await sent())?.sharedMinutes).toBeNull();
  });

  it("logs team minutes typed before the start", async () => {
    show({ startsAt: "2999-01-01T17:00:00.000Z" });
    type(TEAM, "70");

    expect((await sent())?.sharedMinutes).toBe(70);
  });

  it("logs the opening minutes once the session has started", async () => {
    show();

    expect(screen.getByText("Sin registrar")).toBeTruthy();
    expect((await sent())?.sharedMinutes).toBe(80);
  });

  it("keeps team minutes editable without players", async () => {
    show({ players: [] });

    expect(screen.getByText("No hay jugadores en este equipo.")).toBeTruthy();
    expect(await sent()).toEqual({
      sessionId: "session-1",
      sharedMinutes: 80,
      players: [],
    });
  });

  it.each([
    "rejected request",
    "server failure",
  ])("keeps the edits and retries after a %s", async (failure) => {
    save.mockReset();
    if (failure === "rejected request") {
      save.mockRejectedValueOnce(new Error("offline"));
    } else {
      save.mockResolvedValueOnce({ success: false, error: "Datos no válidos" });
    }
    save.mockResolvedValueOnce({ success: true });
    show();
    type(TEAM, "85");
    press("Guardar");

    expect((await screen.findByRole("alert")).textContent).toBe(
      failure === "rejected request"
        ? "No se pudo guardar la sesión. Vuelve a intentarlo."
        : "Datos no válidos"
    );
    expect(screen.getByRole("textbox", { name: TEAM })).toHaveProperty(
      "value",
      "85"
    );

    press("Guardar");

    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    expect(save).toHaveBeenCalledTimes(2);
    expect(save.mock.lastCall?.[0].sharedMinutes).toBe(85);
  });
});
