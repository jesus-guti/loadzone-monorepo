import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import {
  TestEvolution,
  trendTicks,
} from "@/features/physical-tests/test-evolution";
import type { TestResult } from "@/features/physical-tests/test-history";

afterEach(cleanup);

const CORRECT_CMJ_LINK = /^Corregir CMJ/;

const results: TestResult[] = [
  {
    playerId: "ana",
    kind: "CMJ",
    date: "2026-12-09",
    value: 33,
    attempts: [33],
    session: { id: "s1", title: "MD-4", startsAt: "2026-12-09T18:00" },
  },
  {
    playerId: "ana",
    kind: "CMJ",
    date: "2026-12-16",
    value: 34.2,
    attempts: [34.2],
    session: { id: "s2", title: "MD-2", startsAt: "2026-12-16T18:00" },
  },
  {
    playerId: "ana",
    kind: "BODY_WEIGHT",
    date: "2026-12-23",
    value: 72,
    attempts: [72],
    session: null,
  },
];

describe("test evolution", () => {
  it("draws the trend and lists results newest first with their session", () => {
    const { container } = render(
      <TestEvolution results={results} today="2026-12-23" />
    );

    expect(container.querySelectorAll(".recharts-line-dot")).toHaveLength(2);
    screen.getByText("16 dic · +1,2 cm");

    const [cmj] = screen.getAllByRole("button", { name: "Ver resultados" });
    fireEvent.click(cmj);
    expect(
      screen
        .getAllByRole("link", { name: CORRECT_CMJ_LINK })
        .map((link) => link.getAttribute("href"))
    ).toEqual(["/sessions/s2", "/sessions/s1"]);
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("says when a result has no session to correct it in", () => {
    render(<TestEvolution results={results} today="2026-12-23" />);

    const [, weight] = screen.getAllByRole("button", {
      name: "Ver resultados",
    });
    fireEvent.click(weight);

    screen.getByText("Sin sesión");
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("says what will appear when there are no results", () => {
    render(<TestEvolution results={[]} today="2026-12-23" />);

    screen.getByText(
      "Cuando anotes un test en una sesión, aquí verás su último valor y su evolución."
    );
  });
});

it("labels the trend axis with values the test can record", () => {
  expect(trendTicks("SPRINT_10M", [1.72, 1.7])).toEqual([
    1.69, 1.7, 1.71, 1.72, 1.73,
  ]);
  expect(trendTicks("CMJ", [31, 29.6, 32.1])).toEqual([
    29.5, 30.2, 30.9, 31.6, 32.3,
  ]);
});
