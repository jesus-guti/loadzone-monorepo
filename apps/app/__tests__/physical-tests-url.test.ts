import { describe, expect, it } from "vitest";
import { parseTestsView, testsHref } from "@/features/physical-tests/url";

const options = {
  playerIds: ["ana", "bea"],
  fallbackKind: "COOPER",
} as const;

describe("tests page URL", () => {
  it("reads the test", () => {
    expect(parseTestsView({ test: "sprint_10m" }, options)).toEqual({
      by: "test",
      kind: "SPRINT_10M",
    });
  });

  it("prefers a player of the squad over a test", () => {
    expect(parseTestsView({ jugador: "bea", test: "cmj" }, options)).toEqual({
      by: "player",
      playerId: "bea",
    });
    expect(parseTestsView({ jugador: "zoe", test: "cmj" }, options)).toEqual({
      by: "test",
      kind: "CMJ",
    });
  });

  it.each([
    {},
    { test: "yoyo" },
    { test: ["peso"], jugador: ["ana"] },
    { jugador: "zoe" },
  ])("falls back to the given test for %j", (params) => {
    expect(parseTestsView(params, options)).toEqual({
      by: "test",
      kind: "COOPER",
    });
  });

  it("builds a link to each view", () => {
    expect(testsHref({ by: "test", kind: "BODY_WEIGHT" })).toBe(
      "/tests?test=body_weight"
    );
    expect(testsHref({ by: "player", playerId: "ana" })).toBe(
      "/tests?jugador=ana"
    );
  });
});
