import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  type ExternalLoadRow,
  ExternalLoadSection,
} from "./external-load-section";

vi.mock("../actions/catapult-actions", () => ({
  previewCatapult: vi.fn(),
  importCatapult: vi.fn(),
}));

afterEach(() => {
  cleanup();
});

function recording(
  name: string,
  minutesPlayed: number,
  [first, second]: readonly [number, number]
): ExternalLoadRow[] {
  const row = {
    playerId: name,
    minutesPlayed,
    playerLoad: 360,
    hsrM: 900,
    accelerationsOver3: 90,
    hsrZones: [4, 5],
    player: { name },
  };
  return [
    { ...row, split: "1st.half", distanceM: first },
    { ...row, split: "2nd.half", distanceM: second },
    { ...row, split: "all", distanceM: first + second },
  ];
}

const rows = [
  ...recording("Luma Fable", 90, [5000, 4000]),
  ...recording("Orin Fern", 45, [3000, 1500]),
  ...recording("Tavi Quartz", 60, [3000, 3000]),
];

function show(
  props: Partial<Parameters<typeof ExternalLoadSection>[0]> = {}
): HTMLElement {
  return render(
    <ExternalLoadSection
      cancelled={false}
      rows={rows}
      sessionId="session-1"
      sharedMinutes={90}
      type="TRAINING"
      {...props}
    />
  ).container;
}

const FORBIDDEN = /acwr|frecuencia card|bpm|lpm/i;
const SHORT_SAMPLE = /^Orin Fern ?Muestra corta$/;
const RATES = "Carga externa por minuto";
const HALVES = "Comparación entre mitades";

function cells(table: string, name: string): (string | null)[] {
  const header = within(screen.getByRole("table", { name: table })).getByRole(
    "rowheader",
    { name: new RegExp(name) }
  );
  const row = header.closest("tr");
  if (!row) {
    throw new Error(`No row for ${name}`);
  }
  return within(row)
    .getAllByRole("cell")
    .map((cell) => cell.textContent);
}

describe("external load section", () => {
  it("summarises the import and its speed zones", () => {
    const section = show();

    expect(
      screen.getByText(
        "3 jugadores emparejados · pulso ignorado · 2 con minutos parciales"
      )
    ).toBeTruthy();
    expect(
      screen.getByText(
        "Zonas de velocidad de Catapult: HSR suma las zonas 4 y 5. El CSV no incluye los umbrales."
      )
    ).toBeTruthy();
    expect(section.textContent?.match(/pulso/gi)).toHaveLength(1);
    expect(section.textContent).not.toMatch(FORBIDDEN);
  });

  it("derives each player's rates and compares the halves", () => {
    show();

    expect(cells(RATES, "Luma Fable")).toEqual([
      "90",
      "100,0",
      "4,00",
      "10,0",
      "1,00",
    ]);
    expect(cells(HALVES, "Luma Fable")).toEqual([
      "10,0 %",
      "90",
      "20,0 %",
      "+10,0 pts",
    ]);
    expect(cells(HALVES, "Tavi Quartz").slice(-2)).toEqual([
      "0,0 %",
      "-10,0 pts",
    ]);
  });

  it("shows only rates for a short sample", () => {
    show();

    expect(cells(RATES, "Orin Fern")).toEqual([
      "45",
      "100,0",
      "8,00",
      "20,0",
      "2,00",
    ]);
    const orin = screen.getAllByRole("rowheader", {
      name: SHORT_SAMPLE,
    });
    expect(orin).toHaveLength(1);
  });

  it("compares no halves when every sample is short", () => {
    show({ rows: recording("Orin Fern", 45, [3000, 1500]) });

    expect(screen.getAllByRole("table")).toHaveLength(1);
    expect(screen.queryByText("La caída compara", { exact: false })).toBeNull();
  });

  it.each([
    ["a training without team minutes", "TRAINING", null, 2],
    ["a match, whatever the team minutes", "MATCH", 45, 3],
  ] as const)("counts partial minutes on %s", (_case, type, shared, partial) => {
    show({ type, sharedMinutes: shared });

    expect(
      screen.getByText(`${partial} con minutos parciales`, { exact: false })
    ).toBeTruthy();
  });

  it("uses the singular for one player", () => {
    show({ rows: recording("Luma Fable", 80, [4000, 4000]) });

    expect(
      screen.getByText(
        "1 jugador emparejado · pulso ignorado · 1 con minutos parciales"
      )
    ).toBeTruthy();
  });

  it("asks for the file when there is no import", () => {
    show({ rows: [] });

    expect(
      screen.getByText("Sin datos. Importa el CSV de Catapult para rellenarla.")
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Importar Catapult" })
    ).toBeTruthy();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("keeps a cancelled session's import read only", () => {
    show({ cancelled: true });

    expect(screen.getAllByRole("table")).toHaveLength(2);
    expect(
      screen.queryByRole("button", { name: "Importar Catapult" })
    ).toBeNull();
  });

  it("renders nothing for a cancelled session without import", () => {
    expect(show({ cancelled: true, rows: [] }).textContent).toBe("");
  });
});
