// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { signOut } from "next-auth/react";
import { afterEach, expect, it, vi } from "vitest";
import { TokenPersistence } from "../app/[token]/components/token-persistence";
import { SignOutButton } from "../app/components/google-access-button";
import {
  clearPlayerToken,
  getPlayerToken,
  savePlayerToken,
} from "../app/lib/token-storage";

vi.mock("next-auth/react", () => ({ signIn: vi.fn(), signOut: vi.fn() }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  clearPlayerToken();
});

it("persists and clears the cookie when local storage is blocked", () => {
  const blocked = () => {
    throw new DOMException("Blocked", "SecurityError");
  };
  vi.stubGlobal("localStorage", {
    getItem: blocked,
    setItem: blocked,
    removeItem: blocked,
  });
  savePlayerToken("abc+123");
  expect(getPlayerToken()).toBe("abc+123");
  clearPlayerToken();
  expect(getPlayerToken()).toBeNull();
});

it("persists the latest mounted player link", () => {
  const view = render(<TokenPersistence token="first" />);
  view.rerender(<TokenPersistence token="latest" />);

  expect(getPlayerToken()).toBe("latest");
});

it("forgets the saved link on sign-out", async () => {
  savePlayerToken("old-link");
  render(<SignOutButton />);
  await act(async () => {
    screen.getByRole("button", { name: "Cerrar sesión" }).click();
    await Promise.resolve();
  });
  expect(getPlayerToken()).toBeNull();
  expect(signOut).toHaveBeenCalledWith({ callbackUrl: "/" });
});
