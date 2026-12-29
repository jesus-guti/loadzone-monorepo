// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import {
  buildMicrocycleSheet,
  type MicrocyclePlayerInput,
} from "./microcycles";
import { MicrocycleComparisonView } from "./screen";

const ANA = /Ana Ruiz/;
const BRUNO = /Bruno Gil/;
const TEAM = /Media del equipo/;
const NO_ALERT =
  "Verde · Sin alerta: IM por debajo de 1,5 e IFA por debajo de 3000";

const sheet = buildMicrocycleSheet({
  seasonStart: "2026-08-03",
  seasonEnd: "2026-08-23",
  matchDates: [],
  sessionDates: ["2026-08-03", "2026-08-04", "2026-08-10", "2026-08-11"],
  players: [
    {
      id: "ana",
      name: "Ana Ruiz",
      shirtNumber: 8,
      rpeByDate: {
        "2026-08-03": 3,
        "2026-08-04": 7,
        "2026-08-10": 5,
        "2026-08-11": 5,
      },
    },
    {
      id: "bruno",
      name: "Bruno Gil",
      shirtNumber: null,
      rpeByDate: { "2026-08-10": 9 },
    },
  ],
});

function renderView() {
  return render(<MicrocycleComparisonView sheet={sheet} today="2026-08-12" />);
}

function button(name: string | RegExp): HTMLButtonElement {
  return screen.getByRole<HTMLButtonElement>("button", { name });
}

function rowNames(container: HTMLElement, section: "tbody" | "tfoot") {
  return [...container.querySelectorAll(`${section} th[scope="row"] [title]`)]
    .map((name) => name.textContent)
    .filter(Boolean);
}

afterEach(cleanup);

describe("MicrocycleComparisonView", () => {
  it("opens on the week in progress and steps to the ends of the season", () => {
    renderView();
    expect(screen.getByText("Microciclo 2")).toBeTruthy();
    expect(screen.getByText("10 ago – 16 ago")).toBeTruthy();

    fireEvent.click(button("Microciclo anterior"));
    expect(screen.getByText("Microciclo 1")).toBeTruthy();
    expect(screen.getByText("3 ago – 9 ago")).toBeTruthy();
    expect(button("Microciclo anterior").disabled).toBe(true);

    fireEvent.click(button("Microciclo siguiente"));
    fireEvent.click(button("Microciclo siguiente"));
    expect(screen.getByText("Microciclo 3")).toBeTruthy();
    expect(button("Microciclo siguiente").disabled).toBe(true);
  });

  it("keeps a player and the team open at once, across weeks", () => {
    renderView();
    fireEvent.click(button(ANA));
    fireEvent.click(button(TEAM));

    expect(button(ANA).getAttribute("aria-expanded")).toBe("true");
    expect(button(TEAM).getAttribute("aria-expanded")).toBe("true");
    expect(screen.getAllByRole("list")).toHaveLength(2);
    expect(screen.getAllByText(NO_ALERT)).toHaveLength(2);
    expect(screen.getByText("2 respuestas")).toBeTruthy();
    expect(screen.getByText("80 min · RPE medio 7")).toBeTruthy();
    expect(screen.getByText("560 UA")).toBeTruthy();
    expect(screen.getAllByText("80 min · RPE 5")).toHaveLength(2);

    fireEvent.click(button("Microciclo anterior"));

    expect(button(ANA).getAttribute("aria-expanded")).toBe("true");
    expect(button(TEAM).getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText("80 min · RPE 3")).toBeTruthy();
  });

  it("sorts the players and leaves the team in the footer", () => {
    const { container } = renderView();
    expect(rowNames(container, "tbody")).toEqual(["Ana Ruiz", "Bruno Gil"]);

    fireEvent.click(button("Carga semanal (UA)"));

    expect(rowNames(container, "tbody")).toEqual(["Bruno Gil", "Ana Ruiz"]);
    expect(rowNames(container, "tfoot")).toEqual(["Media del equipo"]);

    fireEvent.click(button("IM"));

    expect(rowNames(container, "tbody")).toEqual(["Ana Ruiz", "Bruno Gil"]);
  });

  it("returns from the evolution chart to the same week and open rows", async () => {
    const { container } = renderView();
    fireEvent.click(button(ANA));

    fireEvent.click(button("Evolución"));
    const dialog = within(await screen.findByRole("dialog"));
    expect(container.querySelector("table")).not.toBeNull();
    fireEvent.click(dialog.getByRole("button", { name: "Volver a la tabla" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    expect(screen.getByText("Microciclo 2")).toBeTruthy();
    expect(button(ANA).getAttribute("aria-expanded")).toBe("true");

    fireEvent.click(button("Evolución"));
    const reopened = within(await screen.findByRole("dialog"));
    fireEvent.click(
      reopened.getByRole("button", { name: "Microciclo 1: 800" })
    );
    fireEvent.click(
      reopened.getByRole("button", { name: "Volver a la tabla" })
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    expect(screen.getByText("Microciclo 1")).toBeTruthy();
    expect(button(ANA).getAttribute("aria-expanded")).toBe("true");
  });

  it("folds the metrics down to the weekly load", () => {
    renderView();
    expect(screen.getAllByRole("columnheader")).toHaveLength(6);

    fireEvent.click(button("Plegar métricas"));

    expect(
      screen.getAllByRole("columnheader").map((head) => head.textContent)
    ).toEqual(["Jugador", "Carga semanal (UA)"]);
    expect(button("Desplegar métricas").getAttribute("aria-expanded")).toBe(
      "false"
    );
  });

  it("marks a missing shirt number and indices it cannot calculate", () => {
    renderView();
    const row = within(button(BRUNO));
    expect(row.getByText("–")).toBeTruthy();
    expect(row.getByText("Sin dorsal. Semáforo no calculable.")).toBeTruthy();
    expect(screen.getAllByText("No calculable")).toHaveLength(2);
    expect(
      within(button(ANA)).getByText("Dorsal 8. Verde, sin alerta.")
    ).toBeTruthy();

    fireEvent.click(button(BRUNO));

    expect(
      screen.getByText(
        "Índices no calculables: hacen falta al menos dos registros"
      )
    ).toBeTruthy();
    expect(
      screen.getByText("1 día sin registro fuera del cálculo")
    ).toBeTruthy();
    expect(screen.getByText("Sin registro")).toBeTruthy();
    expect(screen.getByText("Descanso")).toBeTruthy();
    expect(screen.getAllByText("Pendiente")).toHaveLength(4);
  });

  it.each<[string, MicrocyclePlayerInput["rpeByDate"], string]>([
    [
      "the one threshold reached",
      { "2026-08-03": 3, "2026-08-04": 7 },
      "Rojo · Máxima: IM 2,50 ≥ 2,5",
    ],
    [
      "both thresholds reached",
      {
        "2026-08-03": 10,
        "2026-08-04": 10,
        "2026-08-05": 10,
        "2026-08-06": 8,
        "2026-08-07": 8,
        "2026-08-08": 8,
      },
      "Rojo · Máxima: IM 9,00 ≥ 2,5 · IFA 38.880 ≥ 6000",
    ],
  ])("explains the level with %s", (_case, rpeByDate, reason) => {
    const week = buildMicrocycleSheet({
      seasonStart: "2026-08-03",
      seasonEnd: "2026-08-09",
      matchDates: [],
      sessionDates: Array.from(
        { length: 7 },
        (_, index) => `2026-08-0${index + 3}`
      ),
      players: [{ id: "ana", name: "Ana Ruiz", shirtNumber: 8, rpeByDate }],
    });
    render(<MicrocycleComparisonView sheet={week} today="2026-08-09" />);

    fireEvent.click(button(ANA));

    expect(screen.getByText(reason)).toBeTruthy();
  });

  it("keeps the export without players", () => {
    render(
      <MicrocycleComparisonView
        sheet={{ ...sheet, players: [] }}
        today="2026-08-12"
      />
    );

    expect(
      screen.getByText(
        "Añade jugadores al equipo para ver la carga del microciclo."
      )
    ).toBeTruthy();
    expect(button("Exportar").disabled).toBe(false);
    expect(screen.queryByRole("table")).toBeNull();
  });
});
