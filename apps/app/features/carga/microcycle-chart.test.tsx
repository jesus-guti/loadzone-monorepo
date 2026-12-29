// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MicrocycleChart } from "./microcycle-chart";
import { buildMicrocycleSheet, microcycleStatus } from "./microcycles";

const MICROCYCLE_LABEL_PATTERN = /Microciclo 2 · 240 · en curso/;

const sheet = buildMicrocycleSheet({
  seasonStart: "2026-08-03",
  seasonEnd: "2026-08-23",
  matchDates: [],
  sessionDates: ["2026-08-04", "2026-08-06", "2026-08-11"],
  players: [
    {
      id: "p1",
      name: "Ana Ruiz",
      shirtNumber: null,
      rpeByDate: { "2026-08-04": 5, "2026-08-06": 5, "2026-08-11": 3 },
    },
  ],
});

afterEach(cleanup);

function noop(): void {
  // intentionally empty
}

const [, secondWeek] = sheet.microcycles;
if (!secondWeek) {
  throw new Error("The fixture season has three weeks");
}

describe("microcycleStatus", () => {
  it.each([
    ["2026-08-02", ["futuro", "futuro", "futuro"]],
    ["2026-08-10", ["pasado", "en-curso", "futuro"]],
    ["2026-08-16", ["pasado", "en-curso", "futuro"]],
    ["2026-08-24", ["pasado", "pasado", "pasado"]],
  ])("places each week relative to %s", (today, expected) => {
    expect(
      sheet.microcycles.map((item) => microcycleStatus(item, today))
    ).toEqual(expected);
  });
});

describe("MicrocycleChart", () => {
  it("compares every week's load sum and marks the one in progress", () => {
    render(
      <MicrocycleChart
        microcycles={sheet.microcycles}
        onSelect={noop}
        selected={secondWeek}
        today="2026-08-12"
      />
    );

    expect(
      screen.getAllByRole("button").map((bar) => bar.getAttribute("aria-label"))
    ).toEqual([
      "Microciclo 1: 800",
      "Microciclo 2: 240, en curso",
      "Microciclo 3: 0",
    ]);
    expect(screen.getByText(MICROCYCLE_LABEL_PATTERN)).toBeTruthy();
  });

  it("asks to select the week of the pressed bar", () => {
    const onSelect = vi.fn();
    render(
      <MicrocycleChart
        microcycles={sheet.microcycles}
        onSelect={onSelect}
        selected={secondWeek}
        today="2026-08-12"
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "Microciclo 1: 800" }));

    expect(onSelect).toHaveBeenCalledWith(1);
    expect(
      screen.getByRole("button", { pressed: true }).getAttribute("aria-label")
    ).toBe("Microciclo 2: 240, en curso");
  });
});
