import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PlayerTestsPanel } from "@/features/physical-tests/player-tests-panel";
import type { PlayerTestResult } from "@/features/physical-tests/queries";
import { trendTicks } from "@/features/physical-tests/test-evolution";

const stubs = vi.hoisted(() => ({ save: vi.fn() }));

vi.mock("@/features/physical-tests/actions", () => ({
  savePhysicalTestResult: stubs.save,
}));

afterEach(cleanup);

const CORRECT_CMJ_LINK = /^Corregir CMJ/;

const results: PlayerTestResult[] = [
  { kind: "CMJ", date: "2026-12-09", value: 33, attempts: [33] },
  { kind: "CMJ", date: "2026-12-16", value: 34.2, attempts: [34.2] },
  { kind: "BODY_WEIGHT", date: "2026-12-23", value: 72, attempts: [72] },
];

function panel(panelResults: PlayerTestResult[] = results) {
  return (
    <PlayerTestsPanel
      playerId="ana"
      playerName="Ana"
      results={panelResults}
      today="2026-12-23"
    />
  );
}

describe("player tests panel", () => {
  it("prefills today, shows the previous result and saves the next one", async () => {
    stubs.save.mockResolvedValue({ success: true });
    render(panel());

    const weight = screen.getByRole<HTMLInputElement>("textbox", {
      name: "Peso de Ana",
    });
    expect(weight.value).toBe("72,0");
    screen.getByText("Antes: 34,2 cm · 16 dic");

    const jump = screen.getByRole<HTMLInputElement>("textbox", {
      name: "CMJ de Ana, intento 1",
    });
    act(() => jump.focus());
    fireEvent.change(jump, { target: { value: "35" } });
    await act(async () => jump.blur());

    expect(stubs.save).toHaveBeenCalledWith({
      playerId: "ana",
      kind: "CMJ",
      date: "2026-12-23",
      attempts: [35],
    });
    expect(jump.value).toBe("35,0");
    screen.getByText("+0,8 cm");
  });

  it("draws the trend and lists results newest first with a way to correct them", () => {
    const { container } = render(panel());

    expect(container.querySelectorAll(".recharts-line-dot")).toHaveLength(2);
    screen.getByText("16 dic · +1,2 cm");

    const [cmj] = screen.getAllByRole("button", { name: "Ver resultados" });
    fireEvent.click(cmj);
    expect(
      screen
        .getAllByRole("link", { name: CORRECT_CMJ_LINK })
        .map((link) => link.getAttribute("href"))
    ).toEqual([
      "/tests?test=cmj&fecha=2026-12-16",
      "/tests?test=cmj&fecha=2026-12-09",
    ]);
  });

  it("says what will appear when there are no results", () => {
    render(panel([]));

    screen.getByText(
      "Cuando anotes un test, aquí verás su último valor y su evolución."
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
