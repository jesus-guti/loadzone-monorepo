import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  type CatapultPreview,
  importCatapult,
  previewCatapult,
} from "../actions/catapult-actions";
import { CatapultImportButton } from "./catapult-import-button";

const toast = vi.hoisted(() => ({ success: vi.fn() }));

vi.mock("@repo/design-system/components/sonner", () => ({ toast }));
vi.mock("../actions/catapult-actions", () => ({
  previewCatapult: vi.fn(),
  importCatapult: vi.fn(),
}));

const read = vi.mocked(previewCatapult);
const save = vi.mocked(importCatapult);

const splits: CatapultPreview["players"][number]["splits"] = [
  {
    split: "all",
    distanceM: 10_123.4,
    playerLoad: 321.46,
    hsrM: 154,
    accelerationsOver3: 25,
  },
];

const preview: CatapultPreview = {
  csv: { title: "Fable XI v Quartz XI", date: "2023-03-15" },
  session: {
    title: "  fáble xi v quartz xi ",
    type: "TRAINING",
    date: "2023-03-15",
  },
  replacedPlayers: 0,
  assumedMinutes: null,
  roster: [
    { id: "luma", name: "Luma Fable", minutesPlayed: 64 },
    { id: "tavi", name: "Tavi Quartz", minutesPlayed: 80 },
    { id: "orin", name: "Orin Fern", minutesPlayed: 70 },
    { id: "nilo", name: "Nilo Grove", minutesPlayed: null },
  ],
  players: [
    {
      csvName: "L. Fable",
      status: "suggested",
      suggestedPlayerId: "luma",
      splits,
    },
    {
      csvName: "T. Quartz",
      status: "confirmed",
      suggestedPlayerId: "tavi",
      splits,
    },
    {
      csvName: "O. Fern",
      status: "unresolved",
      suggestedPlayerId: null,
      splits,
    },
  ],
};

beforeEach(() => {
  read.mockResolvedValue({ success: true, preview });
  save.mockResolvedValue({ success: true });
});

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

function choose(contents: string): void {
  const file = new File([contents], "export.csv");
  Object.defineProperty(file, "text", { value: async () => contents });
  fireEvent.change(screen.getByLabelText("Archivo CSV de Catapult"), {
    target: { files: [file] },
  });
}

async function open(patch: Partial<CatapultPreview> = {}) {
  read.mockResolvedValue({ success: true, preview: { ...preview, ...patch } });
  render(<CatapultImportButton sessionId="session-1" />);
  choose("csv");
  return within(await screen.findByRole("dialog"));
}

function row(csvName: string) {
  const item = screen
    .getByRole("combobox", { name: `Jugador para ${csvName}` })
    .closest("li");
  if (!item) {
    throw new Error(`No row for ${csvName}`);
  }
  return within(item);
}

async function pick(csvName: string, option: string): Promise<void> {
  fireEvent.click(
    screen.getByRole("combobox", { name: `Jugador para ${csvName}` })
  );
  const item = await screen.findByRole("option", { name: option });
  fireEvent.pointerDown(item, { pointerType: "mouse" });
  fireEvent.click(item);
  await waitFor(() => expect(screen.queryByRole("option")).toBeNull());
}

function typeMinutes(csvName: string, value: string): void {
  fireEvent.change(
    screen.getByRole("textbox", { name: `Minutos de ${csvName}` }),
    { target: { value } }
  );
}

function confirmButton() {
  return screen.getByRole("button", { name: "Confirmar importación" });
}

describe("Catapult import dialog", { timeout: 15_000 }, () => {
  it("shows the file, the suggestions and nothing saved yet", async () => {
    const dialog = await open();

    expect(read).toHaveBeenCalledWith({ sessionId: "session-1", csv: "csv" });
    expect(dialog.getByText("Fable XI v Quartz XI · 15 mar 2023")).toBeTruthy();
    expect(row("L. Fable").getByText("Propuesto")).toBeTruthy();
    expect(row("T. Quartz").getByText("Alias confirmado")).toBeTruthy();
    expect(row("O. Fern").getByText("Sin emparejar")).toBeTruthy();
    expect(row("O. Fern").queryByRole("textbox")).toBeNull();
    expect(save).not.toHaveBeenCalled();
  });

  it("recalculates the rates when the minutes change", async () => {
    await open();
    const luma = row("L. Fable");
    expect(luma.getByText("158,2 m/min")).toBeTruthy();
    expect(luma.getByText("5,02 Player Load/min")).toBeTruthy();
    expect(luma.getByText("2,4 HSR/min")).toBeTruthy();
    expect(luma.queryByText("Muestra corta")).toBeNull();

    typeMinutes("L. Fable", "50");

    expect(luma.getByText("202,5 m/min")).toBeTruthy();
    expect(luma.getByText("6,43 Player Load/min")).toBeTruthy();
    expect(luma.getByText("3,1 HSR/min")).toBeTruthy();
    expect(luma.getByText("Muestra corta")).toBeTruthy();
  });

  it("leaves an unmatched row out until a player is picked", async () => {
    await open();
    expect(screen.getByText("2 de 3 se importan · 1 queda fuera")).toBeTruthy();

    await pick("O. Fern", "Orin Fern");

    expect(screen.getByText("3 de 3 se importan")).toBeTruthy();
    expect(row("O. Fern").getByText("Elegido")).toBeTruthy();
    fireEvent.click(confirmButton());
    await waitFor(() =>
      expect(save).toHaveBeenCalledWith({
        sessionId: "session-1",
        csv: "csv",
        players: [
          { csvName: "L. Fable", playerId: "luma", minutesPlayed: 64 },
          { csvName: "T. Quartz", playerId: "tavi", minutesPlayed: 80 },
          { csvName: "O. Fern", playerId: "orin", minutesPlayed: 70 },
        ],
      })
    );
    expect(toast.success).toHaveBeenCalledWith(
      "Carga externa importada: 3 jugadores"
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("does not send a row that staff left out", async () => {
    await open();

    await pick("T. Quartz", "Dejar fuera");
    fireEvent.click(confirmButton());

    await waitFor(() =>
      expect(save.mock.lastCall?.[0].players).toEqual([
        { csvName: "L. Fable", playerId: "luma", minutesPlayed: 64 },
      ])
    );
    expect(toast.success).toHaveBeenCalledWith(
      "Carga externa importada: 1 jugador"
    );
  });

  it("blocks confirming a player matched twice", async () => {
    await open();

    await pick("O. Fern", "Luma Fable");

    const message = "Este jugador ya está emparejado con otro nombre.";
    expect(row("L. Fable").getByText(message)).toBeTruthy();
    expect(row("O. Fern").getByText(message)).toBeTruthy();
    expect(confirmButton()).toHaveProperty("disabled", true);
    expect(
      screen.getByText("Corrige las filas marcadas para importar.")
    ).toBeTruthy();
  });

  it("asks for the minutes of a player without a proposal", async () => {
    await open();

    await pick("O. Fern", "Nilo Grove");

    expect(
      row("O. Fern").getByText(
        "Sin minutos en esta sesión. Escríbelos o deja fuera al jugador."
      )
    ).toBeTruthy();
    expect(row("O. Fern").queryByText("m/min", { exact: false })).toBeNull();
    expect(confirmButton()).toHaveProperty("disabled", true);

    typeMinutes("O. Fern", "301");
    expect(
      row("O. Fern").getByText("Escribe entre 1 y 300 minutos.")
    ).toBeTruthy();
    expect(confirmButton()).toHaveProperty("disabled", true);

    typeMinutes("O. Fern", "30");
    expect(confirmButton()).toHaveProperty("disabled", false);
  });

  it("cannot confirm with everyone left out", async () => {
    await open();

    await pick("L. Fable", "Dejar fuera");
    await pick("T. Quartz", "Dejar fuera");

    expect(confirmButton()).toHaveProperty("disabled", true);
    expect(
      screen.getByText("Empareja al menos un jugador para importar.")
    ).toBeTruthy();
  });

  it.each([
    "server failure",
    "rejected request",
  ])("keeps every choice after a %s", async (failure) => {
    if (failure === "server failure") {
      save.mockResolvedValueOnce({ success: false, error: "Sin conexión." });
    } else {
      save.mockRejectedValueOnce(new Error("offline"));
    }
    await open();
    await pick("O. Fern", "Orin Fern");
    typeMinutes("L. Fable", "41");

    fireEvent.click(confirmButton());

    expect((await screen.findByRole("alert")).textContent).toBe(
      failure === "server failure"
        ? "Sin conexión."
        : "No se pudo importar la carga externa. Vuelve a intentarlo."
    );
    expect(
      screen.getByRole("textbox", { name: "Minutos de L. Fable" })
    ).toHaveProperty("value", "41");
    expect(screen.getByText("3 de 3 se importan")).toBeTruthy();
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("shows no notice when the file matches the session", async () => {
    const dialog = await open();

    expect(dialog.queryByText("no coincide", { exact: false })).toBeNull();
    expect(dialog.queryByText("Se proponen", { exact: false })).toBeNull();
    expect(dialog.queryByText("se sustituye", { exact: false })).toBeNull();
  });

  it("warns about a different title, date, earlier import and assumed minutes", async () => {
    const dialog = await open({
      session: { title: "MD-1", type: "TRAINING", date: "2026-12-28" },
      replacedPlayers: 1,
      assumedMinutes: 80,
    });

    for (const notice of [
      "El título del CSV («Fable XI v Quartz XI») no coincide con el de la sesión («MD-1»).",
      "La fecha del CSV (15 mar 2023) no coincide con la de la sesión (28 dic 2026).",
      "Esta sesión ya tiene una importación de Catapult con 1 jugador. Al confirmar se sustituye, también sus minutos.",
      "Esta sesión no tiene minutos registrados. Se proponen 80: corrige a quien no la hizo entera.",
    ]) {
      expect(dialog.getByText(notice)).toBeTruthy();
    }
  });

  it("says a match without lineup proposes 95 minutes", async () => {
    const dialog = await open({
      session: { ...preview.session, type: "MATCH" },
      assumedMinutes: 95,
    });

    expect(
      dialog.getByText(
        "Este partido no tiene alineación guardada. Se proponen 95 minutos: corrige a quien no jugó entero."
      )
    ).toBeTruthy();
  });

  it("says why a file could not be read and opens nothing", async () => {
    read.mockResolvedValue({ success: false, error: "No es un CSV." });
    render(<CatapultImportButton sessionId="session-1" />);

    choose("x");

    expect((await screen.findByRole("alert")).textContent).toBe(
      "No es un CSV."
    );
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
