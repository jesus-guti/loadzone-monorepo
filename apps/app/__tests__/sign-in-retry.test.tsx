import { SignIn } from "@repo/auth/components/sign-in";
import { REMEMBER_ME_COOKIE_NAME } from "@repo/auth/session-persistence";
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

it("keeps the password icon decorative while the named button toggles visibility", () => {
  render(<SignIn />);
  const password = screen.getByLabelText("Contraseña");
  const show = screen.getByRole("button", { name: "Mostrar contraseña" });
  show.focus();
  expect(document.activeElement).toBe(show);
  expect(show.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
  fireEvent.click(show);
  expect(password).toHaveProperty("type", "text");
  fireEvent.click(screen.getByRole("button", { name: "Ocultar contraseña" }));
  expect(password).toHaveProperty("type", "password");
});

it("persists the remember preference as a cookie and expires it when unchecked", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockImplementation(() =>
        Promise.resolve(Response.json({ csrfToken: "test" }))
      )
  );
  const submit = vi
    .spyOn(HTMLFormElement.prototype, "submit")
    .mockImplementation(() => {
      // jsdom cannot navigate via native form submission.
    });
  const { unmount } = render(<SignIn />);
  const email = screen.getByRole("textbox", { name: "Correo electrónico" });
  const remember = screen.getByRole("checkbox", {
    name: "Recordarme en este dispositivo",
  });
  fireEvent.change(email, { target: { value: "staff@example.test" } });
  fireEvent.change(screen.getByLabelText("Contraseña"), {
    target: { value: "pass" },
  });
  if (!(remember instanceof HTMLInputElement && remember.checked)) {
    fireEvent.click(remember);
  }
  fireEvent.click(screen.getByRole("button", { name: "Iniciar sesión" }));
  await waitFor(() => expect(submit).toHaveBeenCalledOnce());
  expect(document.cookie).toContain(`${REMEMBER_ME_COOKIE_NAME}=true`);
  unmount();
  render(<SignIn />);
  expect(
    screen.getByRole("checkbox", { name: "Recordarme en este dispositivo" })
  ).toHaveProperty("checked", true);
  expect(
    screen.getByRole("textbox", { name: "Correo electrónico" })
  ).toHaveProperty("value", "staff@example.test");
  fireEvent.click(
    screen.getByRole("checkbox", { name: "Recordarme en este dispositivo" })
  );
  fireEvent.change(screen.getByLabelText("Contraseña"), {
    target: { value: "pass" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Iniciar sesión" }));
  await waitFor(() => expect(submit).toHaveBeenCalledTimes(2));
  expect(document.cookie).not.toContain(`${REMEMBER_ME_COOKIE_NAME}=`);
});
