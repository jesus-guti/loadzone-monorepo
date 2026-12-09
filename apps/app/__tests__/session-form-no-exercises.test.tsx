import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SessionForm } from "@/features/sessions/components/session-form";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock("@/features/sessions/actions/session-actions", () => ({
  createSession: vi.fn(),
}));

afterEach(() => {
  cleanup();
});

describe("SessionForm exercise removal (JES-144)", () => {
  it("creates a session without an exercise library or assignment controls", () => {
    render(
      <SessionForm
        defaultEndsAt="2026-12-10T19:30"
        defaultStartsAt="2026-12-10T18:00"
        locations={["Campo principal"]}
        postReminderMinutes={30}
        preReminderMinutes={120}
      />
    );

    expect(screen.getByRole("button", { name: "Guardar sesión" })).toBeTruthy();
    expect(screen.queryByText("Ejercicios")).toBeNull();
    expect(screen.queryByText("Biblioteca de ejercicios")).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Guardar y crear ejercicio" })
    ).toBeNull();
    expect(
      screen
        .queryAllByRole("link")
        .some((link) =>
          (link.getAttribute("href") ?? "").includes("/exercises")
        )
    ).toBe(false);
  });
});
