import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TeamWellnessWorkspace } from "@/features/wellness/components/team-wellness-workspace";
import type { TeamWellnessPlayer } from "@/lib/team-wellness";

vi.mock("next/link", () => ({
  default: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}));

const ANA_PATTERN = /Ana/;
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

describe("TeamWellnessWorkspace exclusive roster views", () => {
  it("places Tarjetas / Lista above the team summary", () => {
    const { container } = render(
      <TeamWellnessWorkspace players={[createPlayer()]} />
    );

    const text = container.textContent ?? "";
    expect(text.indexOf("Tarjetas")).toBeLessThan(
      text.indexOf("Sin responder")
    );
  });

  it("shows player cards and no comparison table in Tarjetas", () => {
    const { container } = render(
      <TeamWellnessWorkspace players={[createPlayer()]} />
    );

    expect(screen.getByText("Sin responder")).toBeDefined();
    expect(screen.queryByRole("table")).toBeNull();
    expect(
      screen.queryByRole("list", { name: "Comparativa de bienestar" })
    ).toBeNull();
    expect(container.querySelector('[data-slot="card"]')).not.toBeNull();
  });

  it("shows comparison table and mobile list with all metrics in Lista, not cards", () => {
    const { container } = render(
      <TeamWellnessWorkspace players={[createPlayer()]} />
    );

    fireEvent.click(screen.getByRole("tab", { name: LISTA_TAB_PATTERN }));

    expect(screen.getByText("Sin responder")).toBeDefined();
    expect(screen.getByRole("table")).toBeDefined();
    expect(
      within(screen.getByRole("table")).getByText("Jugador Uno")
    ).toBeDefined();
    expect(
      within(screen.getByRole("table")).getByText("Pre sesión")
    ).toBeDefined();
    expect(
      within(screen.getByRole("table")).getByText("Post sesión")
    ).toBeDefined();

    const list = screen.getByRole("list", { name: "Comparativa de bienestar" });
    expect(within(list).getByText("Jugador Uno")).toBeDefined();
    const metricOrder = [
      "Recuperación",
      "Energía",
      "Agujetas",
      "Sueño",
      "Calidad",
      "RPE",
    ];
    expect(
      [
        ...within(list)
          .getByRole("listitem")
          .querySelectorAll(".grid > div > p:first-child"),
      ].map((label) => label.textContent)
    ).toEqual(metricOrder);
    expect(
      within(screen.getByRole("table"))
        .getAllByRole("columnheader")
        .slice(3)
        .map((header) => header.textContent)
    ).toEqual(metricOrder);
    expect(list.parentElement?.classList.contains("md:hidden")).toBe(true);
    expect(
      screen
        .getByRole("table")
        .closest(".md\\:block")
        ?.classList.contains("hidden")
    ).toBe(true);
    expect(within(list).queryByText("Riesgo")).toBeNull();
    expect(within(screen.getByRole("table")).queryByText("Riesgo")).toBeNull();
    expect(
      screen.queryByRole("button", { name: PLAYER_NAME_PATTERN })
    ).toBeNull();
    expect(container.querySelector('[data-slot="card"]')).toBeNull();
  });

  it.each([
    {
      sleepHours: null,
      rpe: null,
      sleep: "—",
      effort: "—",
      sleepTone: "text-text-tertiary",
      rpeTone: "text-text-tertiary",
    },
    {
      sleepHours: 0,
      rpe: 0,
      sleep: "0",
      effort: "0",
      sleepTone: "text-danger",
      rpeTone: "text-success",
    },
    {
      sleepHours: 6,
      rpe: 4.4,
      sleep: "6",
      effort: "4",
      sleepTone: "text-danger",
      rpeTone: "text-success",
    },
    {
      sleepHours: 6.25,
      rpe: 4.5,
      sleep: "6.3",
      effort: "5",
      sleepTone: "text-premium",
      rpeTone: "text-premium",
    },
    {
      sleepHours: 7,
      rpe: 7.4,
      sleep: "7",
      effort: "7",
      sleepTone: "text-premium",
      rpeTone: "text-premium",
    },
    {
      sleepHours: 7.25,
      rpe: 7.5,
      sleep: "7.3",
      effort: "8",
      sleepTone: "text-success",
      rpeTone: "text-danger",
    },
    {
      sleepHours: 8,
      rpe: 11,
      sleep: "8",
      effort: "10",
      sleepTone: "text-success",
      rpeTone: "text-danger",
    },
  ])("presents sleep $sleepHours and RPE $rpe in both layouts", ({
    sleepHours,
    rpe,
    sleep,
    effort,
    sleepTone,
    rpeTone,
  }) => {
    render(
      <TeamWellnessWorkspace
        players={[
          createPlayer({ entries: [{ ...completedEntry, sleepHours, rpe }] }),
        ]}
        wellnessLimits={wellnessLimits}
      />
    );
    fireEvent.click(screen.getByRole("tab", { name: LISTA_TAB_PATTERN }));

    const table = within(screen.getByRole("table"));
    const list = within(
      screen.getByRole("list", { name: "Comparativa de bienestar" })
    );
    const desktopSleep = table.getByRole("img", {
      name: sleepHours === null ? "Sueño sin datos" : `Sueño ${sleep} horas`,
    });
    const desktopRpe = table.getByRole("img", {
      name: rpe === null ? "RPE sin datos" : `RPE ${effort} de 10`,
    });
    const mobileSleep = list.getByText("Sueño").nextElementSibling;
    const mobileRpe = list.getByText("RPE").nextElementSibling;

    for (const element of [desktopSleep, mobileSleep]) {
      expect(element?.textContent).toBe(sleep);
      expect(element?.classList.contains(sleepTone)).toBe(true);
    }
    for (const element of [desktopRpe, mobileRpe]) {
      expect(element?.textContent).toBe(effort);
      expect(element?.classList.contains(rpeTone)).toBe(true);
    }
    if (sleepHours === null && rpe === null) {
      expect(mobileSleep).toBe(
        list.getByRole("img", { name: "Sueño sin datos" })
      );
      expect(mobileRpe).toBe(list.getByRole("img", { name: "RPE sin datos" }));
    }
  });

  it("uses the same severity order on Tarjetas, the desktop table, and the mobile list", () => {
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
      <TeamWellnessWorkspace players={roster} wellnessLimits={wellnessLimits} />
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

it("shows custom answers across views and sorts numbers with blanks last", () => {
  const columns = [
    { key: "PRE:q_mood", label: "Ánimo", form: "PRE", metric: null },
  ] as const;
  const players = [10, 2, null].map((value, index) =>
    createPlayer({
      name: ["Ana", "Bea", "Cris"][index] ?? "",
      id: String(index),
      entries: [
        {
          ...completedEntry,
          recovery: null,
          energy: null,
          soreness: null,
          sleepHours: null,
          sleepQuality: null,
          answers: { "PRE:q_mood": value },
        },
      ],
    })
  );
  render(<TeamWellnessWorkspace columns={columns} players={players} />);
  expect(screen.getByRole("link", { name: ANA_PATTERN }).textContent).toContain(
    "Ánimo10"
  );
  fireEvent.click(screen.getByRole("tab", { name: LISTA_TAB_PATTERN }));
  expect(
    within(
      screen.getByRole("list", { name: "Comparativa de bienestar" })
    ).getAllByText("Ánimo")
  ).toHaveLength(3);
  const table = within(screen.getByRole("table"));
  expect(table.queryByText("Recuperación")).toBeNull();
  const button = table.getByRole("button", { name: "Ánimo" });
  const names = () =>
    table.getAllByRole("link").map((link) => link.textContent);
  fireEvent.click(button);
  expect(names()).toEqual(["Bea", "Ana", "Cris"]);
  fireEvent.click(button);
  expect(names()).toEqual(["Ana", "Bea", "Cris"]);
});

it("sorts by player, Spanish text and boolean answers", () => {
  const columns = [
    { key: "PRE:q_mood", label: "Estado", form: "PRE", metric: null },
    { key: "PRE:q_rest", label: "Descanso", form: "PRE", metric: null },
  ] as const;
  const players = ["Zoe", "Ana"].map((name, index) =>
    createPlayer({
      name,
      id: name,
      entries: [
        {
          ...completedEntry,
          answers: {
            "PRE:q_mood": index ? "Bien" : "Ágil",
            "PRE:q_rest": Boolean(index),
          },
        },
      ],
    })
  );
  render(<TeamWellnessWorkspace columns={columns} players={players} />);
  fireEvent.click(screen.getByRole("tab", { name: LISTA_TAB_PATTERN }));
  const table = within(screen.getByRole("table"));
  function sortBy(name: string) {
    fireEvent.click(table.getByRole("button", { name }));
    return table.getAllByRole("link").map((link) => link.textContent);
  }
  expect(sortBy("Estado")).toEqual(["Zoe", "Ana"]);
  expect(sortBy("Estado")).toEqual(["Ana", "Zoe"]);
  expect(sortBy("Descanso")).toEqual(["Zoe", "Ana"]);
  expect(sortBy("Descanso")).toEqual(["Ana", "Zoe"]);
  expect(sortBy("Jugador")).toEqual(["Ana", "Zoe"]);
  expect(sortBy("Jugador")).toEqual(["Zoe", "Ana"]);
});
