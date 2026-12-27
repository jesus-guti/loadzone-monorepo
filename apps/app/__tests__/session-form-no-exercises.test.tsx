import { cleanup, fireEvent, render, screen } from "@testing-library/react";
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
    render(<SessionForm date="2026-12-10" defaultTime="18:00" />);

    expect(screen.getByRole("button", { name: "Crear sesión" })).toBeTruthy();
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

describe("SessionForm planned minutes", () => {
  it("offers them for a training only, starting at 80", () => {
    render(<SessionForm date="2026-12-10" defaultTime="18:00" />);

    expect(
      screen.getByRole("textbox", { name: "Minutos previstos" })
    ).toHaveProperty("value", "80");

    fireEvent.click(screen.getByRole("button", { name: "Partido" }));

    expect(
      screen.queryByRole("textbox", { name: "Minutos previstos" })
    ).toBeNull();
  });
});
