import { SignIn } from "@repo/auth/components/sign-in";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  window.history.replaceState({}, "", "/");
});

it("keeps the invited email and retries a failed token request despite blocked storage", async () => {
  const blocked = () => {
    throw new DOMException("Blocked", "SecurityError");
  };
  vi.stubGlobal("localStorage", { getItem: blocked, removeItem: blocked });
  window.history.replaceState(
    {},
    "",
    "/?joined=Club&email=staff%40example.org"
  );
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(Response.json({}))
      .mockResolvedValueOnce(Response.json({ csrfToken: "fresh" }))
  );
  const submit = vi
    .spyOn(HTMLFormElement.prototype, "submit")
    .mockImplementation(() => {
      // jsdom cannot navigate via native form submission.
    });
  const { container } = render(<SignIn />);

  expect(screen.getByDisplayValue("staff@example.org").id).toBe("email");
  fireEvent.change(screen.getByLabelText("Contraseña"), {
    target: { value: "abc" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Iniciar sesión" }));
  expect((await screen.findByRole("alert")).textContent).toContain(
    "Vuelve a intentarlo"
  );
  expect(submit).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Iniciar sesión" }));
  await waitFor(() => expect(submit).toHaveBeenCalledTimes(1));
  expect(
    container.querySelector<HTMLInputElement>("[name=csrfToken]")?.value
  ).toBe("fresh");
});
