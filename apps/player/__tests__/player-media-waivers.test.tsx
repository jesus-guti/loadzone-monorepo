// @vitest-environment jsdom

import { StreakCromo } from "@repo/streak-cromo";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { FocusProgress } from "../app/[token]/components/focus-progress";
import { RachaSheet } from "../app/[token]/components/racha-sheet";
import { ProgressDots } from "../app/[token]/prototype-dd-05/shared";
import {
  clearPlayerToken,
  getPlayerToken,
  savePlayerToken,
} from "../app/lib/token-storage";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  clearPlayerToken();
});

const photoUrl = "https://media.example.test/ana.jpg";
const crestUrl = "https://club.example.test/crest.png";

it("reveals the decorative cromo portrait on load and keeps the club crest on portrait failure", () => {
  vi.stubGlobal("matchMedia", () => ({
    matches: true,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  const { container } = render(
    <StreakCromo
      clubCrestUrl={crestUrl}
      imageUrl={photoUrl}
      playerName="Ana"
      restarted={false}
      streakCount={3}
    />
  );

  const [portrait, crest] = container.querySelectorAll("img");
  expect(portrait.src).toBe(photoUrl);
  expect(crest.src).toBe(crestUrl);
  expect([portrait.alt, crest.alt]).toEqual(["", ""]);
  expect(portrait.classList.contains("opacity-0")).toBe(true);
  fireEvent.load(portrait);
  expect(portrait.classList.contains("opacity-100")).toBe(true);
  fireEvent.error(portrait);
  expect(container.querySelector(".cromo-window svg")).not.toBeNull();
  expect(container.querySelector("img")).toBe(crest);
});

it("keeps the player streak trigger named and focusable when its photo fails", () => {
  render(
    <RachaSheet
      imageUrl={photoUrl}
      restarted={false}
      streakCount={3}
      weekDays={[]}
      weekSessionCount={0}
    />
  );
  const trigger = screen.getByRole("button", { name: "Ver racha" });
  trigger.focus();
  const portrait = trigger.querySelector("img");
  if (!portrait) {
    throw new Error("Missing streak portrait");
  }
  expect(portrait.src).toBe(photoUrl);
  expect(portrait.alt).toBe("");
  fireEvent.error(portrait);
  expect(trigger.querySelector("img")).toBeNull();
  expect(screen.getByRole("button", { name: "Ver racha" })).toBe(
    document.activeElement
  );
});

it("updates the active progress dot in place and leaves the caption exposed", () => {
  const { container, rerender } = render(
    <FocusProgress current={0} label="1 de 3" total={3} />
  );
  const dots = container.querySelectorAll('[aria-hidden="true"] > span');
  expect(dots).toHaveLength(3);
  expect(dots[0].classList.contains("scale-125")).toBe(true);
  rerender(<FocusProgress current={1} label="2 de 3" total={3} />);
  expect(screen.getByText("2 de 3").closest("[aria-hidden]")).toBeNull();
  expect(container.querySelectorAll('[aria-hidden="true"] > span')[1]).toBe(
    dots[1]
  );
  expect(dots[1].classList.contains("scale-125")).toBe(true);
});

it("keeps the active age-band prototype dot in its original hidden position", () => {
  const { container, rerender } = render(
    <ProgressDots current={0} total={3} />
  );
  const dots = container.querySelectorAll('[aria-hidden="true"] > span');
  expect(dots).toHaveLength(3);
  expect(dots[0].classList.contains("scale-125")).toBe(true);
  rerender(<ProgressDots current={1} total={3} />);
  expect(container.querySelectorAll('[aria-hidden="true"] > span')[1]).toBe(
    dots[1]
  );
  expect(dots[1].classList.contains("scale-125")).toBe(true);
});

it("reads and clears the encoded player link through cookies when storage is blocked", () => {
  const blocked = () => {
    throw new DOMException("Blocked", "SecurityError");
  };
  vi.stubGlobal("localStorage", {
    getItem: blocked,
    setItem: blocked,
    removeItem: blocked,
  });
  savePlayerToken("test token/á");
  expect(document.cookie).toContain("lz_player_token=test%20token%2F%C3%A1");
  expect(getPlayerToken()).toBe("test token/á");
  clearPlayerToken();
  expect(getPlayerToken()).toBeNull();
});
