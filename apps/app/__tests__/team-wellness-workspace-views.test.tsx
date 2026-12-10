import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TeamWellnessWorkspace } from "@/features/wellness/components/team-wellness-workspace";
import type { TeamWellnessPlayer } from "@/lib/team-wellness";

vi.mock("next/link", () => ({
  default: ({
    children,
    href,
  }: {
    children: ReactNode;
    href: string;
  }) => <a href={href}>{children}</a>,
}));

vi.mock("@/features/wellness/actions/remind-pending-players", () => ({
  remindPendingWellnessPlayers: vi.fn(),
}));

const PLAYER_NAME_PATTERN = /Jugador Uno/;
const LISTA_TAB_PATTERN = /Lista/;

afterEach(() => {
  cleanup();
});

function createPlayer(
  overrides: Partial<TeamWellnessPlayer> = {}
): TeamWellnessPlayer {
  return {
    id: "player_1",
    imageUrl: null,
    name: "Jugador Uno",
    status: "AVAILABLE",
    currentStreak: 0,
    injuryExemptOnEvaluatedDay: false,
    entries: [],
    stats: [],
    ...overrides,
  };
}

describe("TeamWellnessWorkspace exclusive roster views", () => {
  it("places Tarjetas / Lista above the team summary", () => {
    const { container } = render(
      <TeamWellnessWorkspace
        players={[createPlayer()]}
      />
    );

    const text = container.textContent ?? "";
    expect(text.indexOf("Tarjetas")).toBeLessThan(
      text.indexOf("Sin responder")
    );
  });

  it("shows player cards and no comparison table in Tarjetas", () => {
    const { container } = render(
      <TeamWellnessWorkspace
        players={[createPlayer()]}
      />
    );

    expect(screen.getByText("Sin responder")).toBeDefined();
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.queryByRole("list", { name: "Comparativa de bienestar" })).toBeNull();
    expect(container.querySelector('[data-slot="card"]')).not.toBeNull();
  });

  it("shows comparison table and mobile list with all metrics in Lista, not cards", () => {
    const { container } = render(
      <TeamWellnessWorkspace
        players={[createPlayer()]}
      />
    );

    fireEvent.click(screen.getByRole("tab", { name: LISTA_TAB_PATTERN }));

    expect(screen.getByText("Sin responder")).toBeDefined();
    expect(screen.getByRole("table")).toBeDefined();
    expect(
      within(screen.getByRole("table")).getByText("Jugador Uno")
    ).toBeDefined();
    expect(within(screen.getByRole("table")).getByText("Pre sesión")).toBeDefined();
    expect(within(screen.getByRole("table")).getByText("Post sesión")).toBeDefined();

    const list = screen.getByRole("list", { name: "Comparativa de bienestar" });
    expect(within(list).getByText("Jugador Uno")).toBeDefined();
    expect(within(list).getByText("Recuperación")).toBeDefined();
    expect(within(list).getByText("Energía")).toBeDefined();
    expect(within(list).getByText("Agujetas")).toBeDefined();
    expect(within(list).getByText("Sueño")).toBeDefined();
    expect(within(list).getByText("Calidad")).toBeDefined();
    expect(within(list).getByText("RPE")).toBeDefined();
    expect(within(list).queryByText("Riesgo")).toBeNull();
    expect(within(screen.getByRole("table")).queryByText("Riesgo")).toBeNull();
    expect(
      screen.queryByRole("button", { name: PLAYER_NAME_PATTERN })
    ).toBeNull();
    expect(container.querySelector('[data-slot="card"]')).toBeNull();
  });

  it("uses the same severity order on Tarjetas, the desktop table, and the mobile list", () => {
    const wellnessLimits = {
      recovery: 4,
      energy: 2,
      soreness: 4,
      sleepHours: 6,
      sleepQuality: 2,
    };
    const completedEntry = {
      date: "2026-08-26T00:00:00.000Z",
      recovery: 8,
      energy: 4,
      soreness: 1,
      sleepHours: 8,
      sleepQuality: 4,
      rpe: null,
      duration: null,
      physioAlert: false,
      preFilledAt: "2026-08-26T07:00:00.000Z",
      postFilledAt: "2026-08-26T21:00:00.000Z",
    };
    const roster = [
      createPlayer({
        id: "pending",
        name: "Zeta Sana",
        status: "AVAILABLE",
        entries: [],
      }),
      createPlayer({
        id: "completed",
        name: "Alba Lista",
        status: "AVAILABLE",
        entries: [completedEntry],
      }),
      createPlayer({
        id: "injured",
        name: "Carlos Lesionado",
        status: "INJURED",
        entries: [],
      }),
      createPlayer({
        id: "alert",
        name: "Ana Alerta",
        status: "AVAILABLE",
        entries: [
          {
            ...completedEntry,
            recovery: 3,
          },
        ],
      }),
    ];

    const { container } = render(
      <TeamWellnessWorkspace
        players={roster}
        wellnessLimits={wellnessLimits}
      />
    );

    const cardNames = [...container.querySelectorAll('[data-slot="card"]')].map(
      (card) => card.textContent ?? ""
    );
    expect(cardNames[0]).toContain("Ana Alerta");
    expect(cardNames[1]).toContain("Carlos Lesionado");
    expect(cardNames[2]).toContain("Alba Lista");
    expect(cardNames[3]).toContain("Zeta Sana");

    fireEvent.click(screen.getByRole("tab", { name: LISTA_TAB_PATTERN }));

    const table = screen.getByRole("table");
    const tableText = table.textContent ?? "";
    expect(tableText.indexOf("Ana Alerta")).toBeLessThan(
      tableText.indexOf("Carlos Lesionado")
    );
    expect(tableText.indexOf("Carlos Lesionado")).toBeLessThan(
      tableText.indexOf("Alba Lista")
    );
    expect(tableText.indexOf("Alba Lista")).toBeLessThan(
      tableText.indexOf("Zeta Sana")
    );

    const list = screen.getByRole("list", { name: "Comparativa de bienestar" });
    const listText = list.textContent ?? "";
    expect(listText.indexOf("Ana Alerta")).toBeLessThan(
      listText.indexOf("Carlos Lesionado")
    );
    expect(listText.indexOf("Carlos Lesionado")).toBeLessThan(
      listText.indexOf("Alba Lista")
    );
    expect(listText.indexOf("Alba Lista")).toBeLessThan(
      listText.indexOf("Zeta Sana")
    );
  });
});
