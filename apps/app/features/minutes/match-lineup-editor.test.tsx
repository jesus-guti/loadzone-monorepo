import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SubstitutionInput } from "./derive";
import { MatchLineupEditor } from "./match-lineup-editor";

vi.mock("./actions", () => ({
  saveMatchLineup: vi.fn(),
}));

afterEach(() => {
  cleanup();
});

const TITULAR_0_RE = /Titular 0\./;
const kickoff = "2026-12-13T17:00:00.000Z";
const players = [
  ...Array.from({ length: 11 }, (_, index) => ({
    id: `p${index}`,
    name: `Titular ${index} Pérez`,
    imageUrl: null,
  })),
  { id: "bench-1", name: "Suplente Uno", imageUrl: null },
];

const savedChange: SubstitutionInput = {
  minute: 60,
  playerOutId: "p0",
  playerInId: "bench-1",
};

function renderLineup(now: Date, subs: readonly SubstitutionInput[]): void {
  render(
    <MatchLineupEditor
      initialBench={["bench-1"]}
      initialFormation="F_4_4_2"
      initialStarters={players.slice(0, 11).map((player) => player.id)}
      initialSubs={subs}
      now={now}
      players={players}
      sessionId="session-1"
      startsAt={kickoff}
      timeZone="Europe/Madrid"
    />
  );
}

describe("MatchLineupEditor kickoff window", () => {
  it("hides the composer before kickoff and keeps a saved change visible", () => {
    renderLineup(new Date("2026-12-13T16:59:59.000Z"), [savedChange]);

    expect(screen.queryByRole("button", { name: "Anotar cambio" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Expulsión" })).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Minuto del cambio +1" })
    ).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Borrar el cambio del minuto 60" })
    ).toBeNull();
    expect(
      screen.getByText("Los cambios se pueden anotar desde las 18:00")
    ).toBeTruthy();
    expect(screen.getAllByText("60'").length).toBeGreaterThan(0);
    expect(screen.getAllByText(TITULAR_0_RE).length).toBeGreaterThan(0);
    expect(
      screen.getByRole("combobox", { name: "Sistema de juego" })
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "Editar once" })).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Guardar alineación" })
    ).toBeTruthy();
  });

  it("shows the composer at kickoff and after it", () => {
    renderLineup(new Date(kickoff), [savedChange]);

    expect(screen.getByRole("button", { name: "Anotar cambio" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Expulsión" })).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Borrar el cambio del minuto 60" })
    ).toBeTruthy();
    expect(
      screen.queryByText("Los cambios se pueden anotar desde las 18:00")
    ).toBeNull();

    cleanup();
    renderLineup(new Date("2026-12-13T17:00:01.000Z"), []);

    expect(screen.getByRole("button", { name: "Anotar cambio" })).toBeTruthy();
    expect(screen.getByText("Sin cambios todavía.")).toBeTruthy();
  });
});
