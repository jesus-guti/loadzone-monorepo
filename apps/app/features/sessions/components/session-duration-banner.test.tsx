import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { setSessionDuration } from "../actions/set-session-duration";
import { SessionDurationBanner } from "./session-duration-banner";

const OPEN_BANNER = /Anotar minutos/;

vi.mock("../actions/set-session-duration", () => ({
  setSessionDuration: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

it.each([
  "rejected request",
  "server failure",
])("keeps the edited duration available after a %s", async (failure) => {
  const save = vi.mocked(setSessionDuration);
  if (failure === "rejected request") {
    save.mockRejectedValueOnce(new Error("offline"));
  } else {
    save.mockResolvedValueOnce({
      success: false,
      error: "Sesión no encontrada.",
    });
  }
  save.mockResolvedValueOnce({ success: true });
  render(
    <SessionDurationBanner
      savedMinutes={80}
      sessionId="session-1"
      sessionType="TRAINING"
    />
  );
  fireEvent.click(screen.getByRole("button", { name: OPEN_BANNER }));
  const input = screen.getByRole("spinbutton");
  fireEvent.change(input, { target: { value: "85" } });
  fireEvent.click(screen.getByRole("button", { name: "Guardar" }));
  expect(
    screen.getByRole("button", { name: "Guardando…" }).hasAttribute("disabled")
  ).toBe(true);

  const button = await screen.findByRole("button", { name: "Guardar" });

  expect(button.hasAttribute("disabled")).toBe(false);
  expect(input).toHaveProperty("value", "85");
  expect(
    screen.getAllByText(
      failure === "rejected request"
        ? "No se pudieron guardar los minutos. Vuelve a intentarlo."
        : "Sesión no encontrada."
    )
  ).toHaveLength(1);
  fireEvent.click(button);
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(save).toHaveBeenLastCalledWith({
    sessionId: "session-1",
    durationMinutes: 85,
  });
});
