import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { SessionForm } from "@/features/sessions/components/session-form";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));
vi.mock("@/features/sessions/actions/session-actions", () => ({
  createSession: vi.fn(),
}));

afterEach(cleanup);

it("sends the picked tests with a training and none with a match", () => {
  const { container } = render(
    <SessionForm date="2026-12-30" defaultTime="18:00" />
  );
  const picked = () => {
    const form = container.querySelector("form");
    return form ? new FormData(form).getAll("physicalTests") : null;
  };
  expect(picked()).toEqual([]);

  fireEvent.click(screen.getByRole("button", { name: "CMJ" }));
  expect(picked()).toEqual(["CMJ"]);

  fireEvent.click(screen.getByRole("button", { name: "Peso" }));
  expect(picked()).toEqual(["CMJ", "BODY_WEIGHT"]);
  fireEvent.click(screen.getByRole("button", { name: "CMJ" }));
  expect(picked()).toEqual(["BODY_WEIGHT"]);

  fireEvent.click(screen.getByRole("button", { name: "Partido" }));
  expect(picked()).toEqual([]);
});
