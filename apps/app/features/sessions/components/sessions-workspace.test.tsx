import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CalendarSession } from "./session-calendar";
import { SessionsWorkspace } from "./sessions-workspace";

const url = vi.hoisted(() => ({ pathname: "/sessions", search: "" }));

vi.mock("next/navigation", () => ({
  usePathname: () => url.pathname,
  useSearchParams: () => new URLSearchParams(url.search),
  useRouter: () => ({ refresh: vi.fn() }),
}));

vi.mock("../actions/session-actions", () => ({ moveSession: vi.fn() }));

const sessions: readonly CalendarSession[] = [
  {
    id: "s1",
    title: "Entrenamiento MD-1",
    type: "TRAINING",
    status: "SCHEDULED",
    startsAt: new Date(2026, 11, 23, 18, 0).toISOString(),
    endsAt: new Date(2026, 11, 23, 19, 20).toISOString(),
    href: "/sessions/s1",
    tests: "CMJ, Peso",
  },
];

// A new element each time, so rerendering picks up the mocked URL.
function workspace(): ReactElement {
  return (
    <SessionsWorkspace sessions={sessions}>
      <p>Contenido</p>
    </SessionsWorkspace>
  );
}

const TRAINING_CHIP = /Entrenamiento MD-1/;

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 10, 12, 0));
  url.pathname = "/sessions";
  url.search = "";
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

// CSS picks the week strip or the whole calendar, so jsdom shows both.
function week() {
  return within(screen.getByRole("list", { name: "Semana" }));
}

function weekDays(): HTMLElement[] {
  return week().getAllByRole("listitem");
}

describe("SessionsWorkspace", () => {
  it("shows the full calendar and no sheet on /sessions", () => {
    render(workspace());

    expect(screen.getByText("Diciembre 2026")).toBeTruthy();
    expect(screen.queryByRole("list", { name: "Semana" })).toBeNull();
    expect(screen.queryByRole("region", { name: "Sesión" })).toBeNull();
  });

  it("collapses to the week of the open session, with that day current", () => {
    url.pathname = "/sessions/s1";
    render(workspace());

    expect(weekDays()).toHaveLength(7);
    const current = weekDays().filter(
      (day) => day.getAttribute("aria-current") === "date"
    );
    expect(current).toHaveLength(1);
    expect(current[0]?.textContent).toContain("23");
    expect(
      screen
        .getAllByRole("link", { name: TRAINING_CHIP })
        .map((chip) => chip.getAttribute("aria-current"))
    ).toEqual(["page", "page"]);
    expect(screen.getByText("miércoles, 23 de diciembre")).toBeTruthy();
    expect(screen.getByText("Contenido")).toBeTruthy();
    expect(
      screen
        .getByRole("link", { name: "Volver al calendario" })
        .getAttribute("href")
    ).toBe("/sessions");
  });

  it("keeps the week view and moves to the selected day across open and close", () => {
    const { rerender } = render(workspace());
    fireEvent.click(screen.getByRole("button", { name: "Semana" }));

    url.pathname = "/sessions/new";
    url.search = "date=2027-01-13";
    rerender(workspace());
    expect(screen.getByText("miércoles, 13 de enero")).toBeTruthy();

    url.pathname = "/sessions";
    url.search = "";
    rerender(workspace());
    expect(screen.getByText("11 - 17 Enero 2027")).toBeTruthy();
  });

  it("keeps the calendar where it was for a session outside the loaded range", () => {
    url.pathname = "/sessions/old";
    render(workspace());

    expect(
      weekDays().filter((day) => day.getAttribute("aria-current") === "date")
    ).toHaveLength(0);
    expect(
      week().getByRole("link", { name: "Crear sesión el 2026-12-10" })
    ).toBeTruthy();
  });
});
