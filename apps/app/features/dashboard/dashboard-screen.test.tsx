import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DashboardScreen } from "./dashboard-screen";
import type { DashboardPlayer, DashboardQuery } from "./dashboard-state";

const navigation = vi.hoisted(() => ({
  push: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: navigation.push }),
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
  }: {
    readonly href: string;
    readonly children: ReactNode;
  }) => <a href={href}>{children}</a>,
}));

const ana: DashboardPlayer = {
  id: "ana",
  name: "Ana Ruiz",
  imageUrl: null,
};
const biel: DashboardPlayer = {
  id: "biel",
  name: "Biel Soler García de los Santos y Montes",
  imageUrl: null,
};

const playerView: DashboardQuery = { view: "jugador", playerId: "ana" };

afterEach(() => {
  cleanup();
  navigation.push.mockReset();
});

describe("DashboardScreen", () => {
  it("links an empty roster to add a player", () => {
    render(
      <DashboardScreen
        players={[]}
        query={{ view: "jugador", playerId: null }}
      />
    );

    expect(
      screen.getByRole("heading", { level: 2, name: "No hay jugadores" })
    ).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Añadir jugador" }).getAttribute("href")
    ).toBe("/players/new");
    expect(
      screen.queryByRole("button", { name: "Jugador siguiente" })
    ).toBeNull();
  });

  it("moves to the next player through the URL without leaving the route", () => {
    render(<DashboardScreen players={[ana, biel]} query={playerView} />);

    expect(
      screen.getByRole("heading", { level: 2, name: ana.name })
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Jugador siguiente" }));

    expect(navigation.push).toHaveBeenCalledWith("/dashboard?jugador=biel", {
      scroll: false,
    });
  });

  it("disables both arrows when the roster has one player", () => {
    render(<DashboardScreen players={[ana]} query={playerView} />);

    expect(
      screen.getByRole("button", { name: "Jugador anterior" })
    ).toHaveProperty("disabled", true);
    expect(
      screen.getByRole("button", { name: "Jugador siguiente" })
    ).toHaveProperty("disabled", true);
  });

  it("shows a long player name in the heading", () => {
    render(
      <DashboardScreen
        players={[biel]}
        query={{ view: "jugador", playerId: "biel" }}
      />
    );

    expect(
      screen.getByRole("heading", { level: 2, name: biel.name })
    ).toBeTruthy();
  });

  it("keeps the team view empty until its own readings exist", () => {
    render(
      <DashboardScreen
        players={[ana]}
        query={{ view: "equipo", playerId: "ana" }}
      />
    );

    expect(
      screen.getByRole("heading", { level: 2, name: "Equipo" })
    ).toBeTruthy();
    expect(
      screen.getByText(
        "Aquí verás el equipo de un vistazo. Todavía no hay lecturas."
      )
    ).toBeTruthy();
    expect(screen.queryByText("Sin lectura todavía.")).toBeNull();
  });

  it("explains a player id that is not on the active team", () => {
    render(
      <DashboardScreen
        players={[ana]}
        query={{ view: "jugador", playerId: "nadie" }}
      />
    );

    expect(
      screen.getByRole("heading", {
        level: 2,
        name: "Este jugador no está en el equipo",
      })
    ).toBeTruthy();
    expect(
      screen.getByRole("combobox", { name: "Elegir jugador" })
    ).toBeTruthy();
  });
});
