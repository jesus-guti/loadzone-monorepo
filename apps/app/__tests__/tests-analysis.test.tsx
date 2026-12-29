import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { TestResult } from "@/features/physical-tests/test-history";
import { TestsAnalysis } from "@/features/physical-tests/tests-analysis";
import type { TestsView } from "@/features/physical-tests/url";

const stubs = vi.hoisted(() => ({ push: vi.fn() }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: stubs.push }),
}));

afterEach(cleanup);

const ANA = /Ana$/;
const BEA = /Bea$/;

const players = [
  { id: "ana", name: "Ana", imageUrl: null },
  { id: "bea", name: "Bea", imageUrl: null },
  { id: "carla", name: "Carla", imageUrl: null },
];

function result({
  playerId = "ana",
  kind = "CMJ",
  date,
  value,
  session,
}: Partial<Pick<TestResult, "playerId" | "kind">> &
  Pick<TestResult, "date" | "value" | "session">): TestResult {
  return { playerId, kind, date, value, attempts: [value], session };
}

const md4 = { id: "s1", title: "MD-4", startsAt: "2026-12-09T18:00" };
const md2 = { id: "s2", title: "MD-2", startsAt: "2026-12-16T18:00" };
const md1 = { id: "s3", title: "MD-1", startsAt: "2026-12-19T18:00" };

const results: TestResult[] = [
  result({ date: "2026-12-09", value: 33, session: md4 }),
  result({ playerId: "bea", date: "2026-12-09", value: 30, session: md4 }),
  result({ date: "2026-12-16", value: 34.2, session: md2 }),
  result({ date: "2026-12-19", value: 33.7, session: md1 }),
  result({
    kind: "BODY_WEIGHT",
    date: "2026-12-23",
    value: 72,
    session: null,
  }),
];

function show(
  view: TestsView = { by: "test", kind: "CMJ" },
  shown: readonly TestResult[] = results
) {
  return render(
    <TestsAnalysis
      players={players}
      results={shown}
      today="2026-12-23"
      view={view}
    />
  );
}

function tables() {
  return screen.getAllByRole("table");
}

function texts(elements: HTMLElement[]) {
  return elements.map((element) => element.textContent);
}

function rowOf(table: HTMLElement, name: RegExp) {
  return within(table).getByRole("row", {
    name: (_, row) => {
      const header = row.querySelector('th[scope="row"]');
      return name.test(header?.textContent ?? "");
    },
  });
}

function href(name: string) {
  return screen.getByRole("link", { name }).getAttribute("href");
}

describe("tests analysis", () => {
  it("shows when each test was done and in which session", () => {
    show();
    const [timeline] = tables();

    expect(texts(within(timeline).getAllByRole("columnheader"))).toEqual([
      "Test",
      "9 dicMD-4",
      "16 dicMD-2",
      "19 dicMD-1",
      "23 dicSin sesión",
    ]);
    expect(href("MD-4")).toBe("/sessions/s1");
    expect(href("MD-1")).toBe("/sessions/s3");
    expect(texts(within(timeline).getAllByRole("rowheader"))).toEqual([
      "CMJ",
      "Peso",
    ]);
    expect(within(timeline).getAllByText("2 jugadores")).toHaveLength(1);
    expect(within(timeline).getAllByText("1 jugador")).toHaveLength(3);
  });

  it("shows each player's values, changes and trend for a test", () => {
    show();
    const [, squad] = tables();

    screen.getByRole("heading", { name: "CMJ (cm)" });
    expect(texts(within(squad).getAllByRole("columnheader"))).toEqual([
      "Jugador",
      "9 dic",
      "16 dic",
      "19 dic",
      "Evolución",
      "Cambio",
    ]);
    expect(within(squad).getAllByRole("rowheader")).toHaveLength(2);
    const ana = rowOf(squad, ANA);
    const bea = rowOf(squad, BEA);
    expect(texts(within(ana).getAllByRole("cell"))).toEqual([
      "33,0",
      "34,2+1,2 cm",
      "33,7−0,5 cm",
      "",
      "+0,7 cm",
    ]);
    expect(texts(within(bea).getAllByRole("cell"))).toEqual([
      "30,0",
      "—",
      "—",
      "",
      "—",
    ]);
    expect(
      ana
        .querySelector("polyline")
        ?.getAttribute("points")
        ?.split(" ")
        .map((point) => Number(point.split(",")[0]).toFixed(1))
    ).toEqual(["4.0", "65.6", "92.0"]);
    expect(bea.querySelector("polyline")).toBeNull();
    expect(
      within(ana).getByRole("link", { name: ANA }).getAttribute("href")
    ).toBe("/tests?jugador=ana");
  });

  it("switches between tests with results and between the two views", () => {
    show();

    expect(
      screen
        .getByRole("link", { name: "Por test" })
        .getAttribute("aria-current")
    ).toBe("page");
    expect(href("Por jugador")).toBe("/tests?jugador=ana");
    expect(
      within(screen.getByRole("navigation", { name: "Tests" }))
        .getAllByRole("link")
        .map((link) => [link.textContent, link.getAttribute("href")])
    ).toEqual([
      ["CMJ", "/tests?test=cmj"],
      ["Peso", "/tests?test=body_weight"],
    ]);
  });

  it("says so for a test without results", () => {
    show({ by: "test", kind: "COOPER" });

    screen.getByText("Todavía no hay resultados de este test.");
    expect(tables()).toHaveLength(1);
  });

  it("shows one player's evolution and lets another be picked", async () => {
    show({ by: "player", playerId: "ana" });

    expect(texts(screen.getAllByRole("heading", { level: 3 }))).toEqual([
      "CMJ",
      "Peso",
    ]);
    screen.getByText("33,7 cm");
    screen.getByText("19 dic · −0,5 cm");
    expect(href("Por test")).toBe("/tests?test=body_weight");

    await act(async () => {
      fireEvent.click(screen.getByRole("combobox", { name: "Elegir jugador" }));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole("option", { name: BEA }));
    });
    expect(stubs.push).toHaveBeenCalledWith("/tests?jugador=bea");
  });

  it("points to Sessions when there are no results", () => {
    show({ by: "test", kind: "CMJ" }, []);

    screen.getByText(
      "Todavía no hay resultados. Anótalos en la sección Test de una sesión."
    );
    expect(href("Ir a Sesiones")).toBe("/sessions");
    expect(screen.queryByRole("table")).toBeNull();
  });

  it.each<TestsView>([
    { by: "test", kind: "CMJ" },
    { by: "player", playerId: "ana" },
  ])("never asks for a value in the $by view", (view) => {
    show(view);

    expect(screen.queryByRole("textbox")).toBeNull();
  });
});
