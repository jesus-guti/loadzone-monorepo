import { cleanup, render, screen, within } from "@testing-library/react";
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
const AVISAR_RE = /Avisar a partir de las/;
const ANA_RE = /Ana G\./;
const LUIS_RE = /Luis P\./;
const kickoff = "2026-12-13T17:00:00.000Z";
const heading = {
  club: "Club Norte",
  team: "Juvenil A",
  crestUrl: null,
  title: "Partido vs Club Sur",
  location: null,
};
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
      heading={heading}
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

describe("MatchLineupEditor", () => {
  it("does not offer stoppage, extra time, or a prompt hour", () => {
    renderLineup(new Date(kickoff), []);

    expect(
      screen.getByRole("button", { name: "Guardar alineación" })
    ).toBeTruthy();
    expect(screen.queryByText("Descuento")).toBeNull();
    expect(screen.queryByText("Prórroga")).toBeNull();
    expect(screen.queryByRole("button", { name: "Guardar hora" })).toBeNull();
    expect(screen.queryByText(AVISAR_RE)).toBeNull();
  });

  it("prints a report once someone is in the lineup", () => {
    render(
      <MatchLineupEditor
        heading={heading}
        initialBench={[]}
        initialFormation="F_4_4_2"
        initialStarters={[]}
        initialSubs={[]}
        players={players}
        sessionId="session-1"
        startsAt={kickoff}
        timeZone="Europe/Madrid"
      />
    );
    expect(screen.queryByLabelText("Informe de alineación")).toBeNull();

    cleanup();
    renderLineup(new Date(kickoff), []);
    expect(
      within(screen.getByLabelText("Informe de alineación")).getByText(
        "Partido vs Club Sur"
      )
    ).toBeTruthy();
  });

  it("shows the photo on a starter who has one and initials on one who does not", () => {
    render(
      <MatchLineupEditor
        heading={heading}
        initialBench={[]}
        initialFormation="F_4_3_3"
        initialStarters={["p1", "p2"]}
        initialSubs={[]}
        players={[
          {
            id: "p1",
            name: "Ana García",
            imageUrl: "https://example.test/ana.jpg",
          },
          { id: "p2", name: "Luis Pérez", imageUrl: null },
        ]}
        sessionId="session-3"
        startsAt="2020-01-01T12:00:00.000Z"
        timeZone="Europe/Madrid"
      />
    );

    const ana = screen.getByRole("button", { name: ANA_RE });
    expect(ana.querySelector("img")?.getAttribute("src")).toBe(
      "https://example.test/ana.jpg"
    );
    const luis = screen.getByRole("button", { name: LUIS_RE });
    expect(luis.querySelector("img")).toBeNull();
    expect(luis.textContent).toContain("LP");
  });
});
