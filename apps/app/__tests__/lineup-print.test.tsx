import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  cleanup,
  isInaccessible,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import LineupPrintFixturePage from "@/app/(unauthenticated)/lineup-print-fixture/page";

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  usePathname: () => "/lineup-print-fixture",
  useRouter: () => ({ prefetch: vi.fn(), push: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@repo/auth/client", () => ({
  signOut: vi.fn(),
  useSession: () => ({ data: null }),
}));
vi.mock("@/actions/active-season", () => ({ setActiveSeason: vi.fn() }));
vi.mock("@/actions/active-team", () => ({ setActiveTeam: vi.fn() }));
vi.mock("@/actions/profile-actions", () => ({
  updateCurrentUserProfile: vi.fn(),
}));
vi.mock("@/features/minutes/actions", () => ({ saveMatchLineup: vi.fn() }));
vi.mock("@/features/physical-tests/actions", () => ({
  setSessionTest: vi.fn(),
}));
vi.mock("@/features/seasons/components/create-season-dialog", () => ({
  CreateSeasonDialog: () => null,
}));
vi.mock("@/features/settings/components/create-team-dialog", () => ({
  CreateTeamDialog: () => null,
}));
vi.mock("@/features/sessions/actions/catapult-actions", () => ({
  previewCatapult: vi.fn(),
  importCatapult: vi.fn(),
}));
vi.mock("@/features/sessions/actions/session-actions", () => ({
  cancelSession: vi.fn(),
  deleteSession: vi.fn(),
  moveSession: vi.fn(),
  saveTrainingRecord: vi.fn(),
}));

const PRINT_CSS = readFileSync(
  resolve(import.meta.dirname, "../app/print.css"),
  "utf8"
);
const MINUTES_RE = /\d+'/;

const stylesheet = document.createElement("style");

beforeEach(() => {
  vi.stubEnv("LINEUP_PRINT_FIXTURE", "1");
  vi.stubGlobal("matchMedia", (query: string) => ({
    addEventListener: vi.fn(),
    matches: false,
    media: query,
    removeEventListener: vi.fn(),
  }));
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-13T19:00:00"));
  stylesheet.textContent = PRINT_CSS;
  document.head.append(stylesheet);
});

afterEach(() => {
  cleanup();
  stylesheet.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

function applyPrintMedia(): void {
  stylesheet.textContent = PRINT_CSS.replace("@media print", "@media screen");
}

function isShown(element: HTMLElement): boolean {
  return !isInaccessible(element);
}

it("prints a match as the lineup report alone", () => {
  render(<LineupPrintFixturePage />);

  const report = screen.getByLabelText("Informe de alineación");
  const sheet = within(report);
  const navigation = screen.getByRole("navigation");
  const calendar = screen.getByRole("list", { name: "Semana" });
  const minutes = screen.getByText("↓75'");
  const save = screen.getByText("Guardar alineación");
  const appOnly = [navigation, calendar, minutes, save];

  expect(within(calendar).getByText("Entrenamiento MD-3")).toBeTruthy();
  expect(appOnly.filter(isShown)).toHaveLength(4);
  expect(isShown(report)).toBe(false);

  applyPrintMedia();

  expect(appOnly.filter(isShown)).toEqual([]);
  expect(
    Array.from(document.body.children).filter(
      (child) => child instanceof HTMLElement && isShown(child)
    )
  ).toEqual([report]);
  for (const text of [
    "CD Valdeluz · Juvenil A",
    "Partido vs UD Monteclaro",
    "domingo, 13 de diciembre de 2026, 18:00 · Campo Municipal La Dehesa",
    "Iker Salvatierra",
    "Izan Robledo",
  ]) {
    expect(isShown(sheet.getByText(text))).toBe(true);
  }
  expect(report.textContent).not.toMatch(MINUTES_RE);
  expect(report.querySelectorAll("button, a, select, input")).toHaveLength(0);
});
