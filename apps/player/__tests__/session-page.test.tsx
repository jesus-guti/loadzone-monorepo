// @vitest-environment jsdom

import { FOCUS_COPY } from "@repo/check-in-form/focus-copy";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ComponentProps } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { SessionPage } from "../app/[token]/components/session-page";

vi.mock("next/navigation", () => ({
  usePathname: () => "/player-token",
  useRouter: () => ({ refresh: vi.fn(), replace: vi.fn() }),
}));
vi.mock("../app/[token]/actions/acknowledge-streak-apology", () => ({
  acknowledgeStreakApology: vi.fn(),
}));
vi.mock("@repo/streak-cromo", () => ({ StreakCromo: () => null }));
vi.mock("../app/[token]/components/racha-sheet", () => ({
  RachaSheet: () => null,
}));
vi.mock("../app/[token]/components/pain-alert-form", () => ({
  PainAlertForm: () => null,
}));
vi.mock("../app/[token]/components/post-session-form", () => ({
  PostSessionForm: () => null,
}));
vi.mock("../app/[token]/components/pre-session-form", () => ({
  PreSessionForm: ({ date }: { date: string }) => (
    <label htmlFor="pre-draft">
      Borrador del {date}
      <input id="pre-draft" />
    </label>
  ),
}));
vi.mock("../app/[token]/components/push-prompt", () => ({
  PushPrompt: () => null,
}));

const today = "2026-12-23";
const yesterday = "2026-12-22";
const props: ComponentProps<typeof SessionPage> = {
  token: "player-token",
  playerName: "Ana",
  teamName: "Equipo",
  currentStreak: 1,
  playingPosition: null,
  shirtNumber: null,
  teammateStreaks: [],
  apiUrl: "https://api.example.com",
  vapidPublicKey: undefined,
  selectedDate: today,
  selectedEntry: { preFilledAt: new Date(today), postFilledAt: null },
  selectedSession: null,
  preTemplate: null,
  postTemplate: null,
  ageBand: "INDEPENDENT",
  parentalSupervisionActive: false,
  pushConsent: { uiMode: "blocked", canSubscribe: false, canOptOut: false },
  rachaWeekDays: [],
  rachaWeekSessionCount: 0,
  todayCivil: today,
  graceNote: null,
  showStreakApology: false,
};

function openPreSessionEdit(date: string) {
  fireEvent.click(screen.getByRole("tab", { name: "Pre-sesión" }));
  fireEvent.click(screen.getByRole("button", { name: FOCUS_COPY.editPre }));
  return screen.getByRole<HTMLInputElement>("textbox", {
    name: `Borrador del ${date}`,
  });
}

function editPreSession(date: string) {
  const draft = openPreSessionEdit(date);
  fireEvent.change(draft, { target: { value: "Borrador" } });
  draft.focus();
  return draft;
}

afterEach(cleanup);

it("preserves the editing tab, draft and focus through a same-day refresh", () => {
  const { rerender } = render(<SessionPage {...props} />);
  const draft = editPreSession(today);

  rerender(
    <SessionPage
      {...props}
      currentStreak={2}
      selectedEntry={{ preFilledAt: new Date(today), postFilledAt: null }}
    />
  );

  expect(
    screen
      .getByRole("tab", { name: "Pre-sesión" })
      .getAttribute("aria-selected")
  ).toBe("true");
  expect(screen.getByRole("textbox", { name: `Borrador del ${today}` })).toBe(
    draft
  );
  expect(draft.value).toBe("Borrador");
  expect(document.activeElement).toBe(draft);
});

it("resets the edit when navigating to a different date", () => {
  const { rerender } = render(<SessionPage {...props} />);
  const draft = editPreSession(today);
  const dateButton = screen.getByRole("button", { name: "Cambiar fecha" });
  dateButton.focus();

  rerender(
    <SessionPage
      {...props}
      selectedDate={yesterday}
      selectedEntry={{ preFilledAt: new Date(yesterday), postFilledAt: null }}
    />
  );

  expect(
    screen
      .getByRole("tab", { name: "Post-sesión" })
      .getAttribute("aria-selected")
  ).toBe("true");
  expect(draft.isConnected).toBe(false);
  expect(document.activeElement).toBe(dateButton);
  expect(openPreSessionEdit(yesterday).value).toBe("");
});
