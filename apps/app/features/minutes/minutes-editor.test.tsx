import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MinutesEditor } from "./minutes-editor";

vi.mock("./actions", () => ({
  saveMatchLineup: vi.fn(),
  saveSharedMinutes: vi.fn(),
}));

afterEach(() => {
  cleanup();
});

const players = [
  { id: "p1", name: "Ana García" },
  { id: "p2", name: "Luis Pérez" },
];

describe("MinutesEditor", () => {
  it("does not offer stoppage, extra time, or a prompt hour on a match", () => {
    render(
      <MinutesEditor
        initialBench={["p2"]}
        initialFormation="F_4_4_2"
        initialStarters={["p1"]}
        initialSubs={[]}
        isMatch
        players={players}
        sessionId="session-1"
        sharedMinutes={null}
      />
    );

    expect(
      screen.getByRole("button", { name: "Guardar alineación" })
    ).toBeTruthy();
    expect(screen.queryByText("Descuento")).toBeNull();
    expect(screen.queryByText("Prórroga")).toBeNull();
    expect(screen.queryByRole("button", { name: "Guardar hora" })).toBeNull();
    expect(screen.queryByText(/Avisar a partir de las/)).toBeNull();
  });

  it("does not offer a prompt hour on a training", () => {
    render(
      <MinutesEditor
        initialBench={[]}
        initialFormation="F_4_4_2"
        initialStarters={[]}
        initialSubs={[]}
        isMatch={false}
        players={players}
        sessionId="session-2"
        sharedMinutes={80}
      />
    );

    expect(
      screen.getByRole("button", { name: "Guardar minutos" })
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Guardar hora" })).toBeNull();
  });
});
