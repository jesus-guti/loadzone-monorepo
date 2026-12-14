import { describe, expect, it } from "vitest";
import {
  adjacentPlayerId,
  type DashboardPlayer,
  dashboardHref,
  defaultPlayerHref,
  parseDashboardQuery,
  resolvePlayerPane,
} from "./dashboard-state";

const players: readonly DashboardPlayer[] = [
  { id: "ana", name: "Ana", imageUrl: null },
  { id: "biel", name: "Biel", imageUrl: null },
  { id: "cruz", name: "Cruz", imageUrl: null },
];

describe("dashboard URL", () => {
  it("opens the player view when the query is empty or unknown", () => {
    expect(parseDashboardQuery({})).toEqual({
      view: "jugador",
      playerId: null,
    });
    expect(parseDashboardQuery({ vista: "otro", jugador: "  " })).toEqual({
      view: "jugador",
      playerId: null,
    });
  });

  it("keeps a shared player and the team view", () => {
    expect(
      parseDashboardQuery({ vista: ["equipo"], jugador: ["ana"] })
    ).toEqual({
      view: "equipo",
      playerId: "ana",
    });
    expect(dashboardHref({ view: "equipo", playerId: "ana" })).toBe(
      "/dashboard?vista=equipo&jugador=ana"
    );
    expect(dashboardHref({ view: "jugador", playerId: "ana" })).toBe(
      "/dashboard?jugador=ana"
    );
  });

  it("points a first visit at the first player by name", () => {
    expect(defaultPlayerHref(players)).toBe("/dashboard?jugador=ana");
    expect(defaultPlayerHref([])).toBeNull();
  });
});

describe("dashboard roster", () => {
  it("resolves empty, missing, and selected players", () => {
    expect(resolvePlayerPane([], "ana")).toEqual({ status: "empty" });
    expect(resolvePlayerPane(players, "nadie")).toEqual({ status: "missing" });
    expect(resolvePlayerPane(players, "biel")).toEqual({
      status: "selected",
      player: players[1],
      index: 1,
    });
  });

  it("steps to the previous and next player and stops at the ends", () => {
    expect(adjacentPlayerId(players, "biel", -1)).toBe("ana");
    expect(adjacentPlayerId(players, "biel", 1)).toBe("cruz");
    expect(adjacentPlayerId(players, "ana", -1)).toBeNull();
    expect(adjacentPlayerId(players, "cruz", 1)).toBeNull();
    expect(adjacentPlayerId(players, "nadie", 1)).toBeNull();
  });
});
