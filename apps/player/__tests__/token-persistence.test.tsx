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

it("only sends the latest mounted token to a late service worker", async () => {
  const postMessage = vi.fn();
  vi.stubGlobal("navigator", {
    serviceWorker: { ready: Promise.resolve({ active: { postMessage } }) },
  });
  const view = render(<TokenPersistence token="first" />);
  view.rerender(<TokenPersistence token="latest" />);
  await act(async () => {
    await Promise.resolve();
  });
  expect(postMessage.mock.calls).toEqual([
    [{ type: "SET_TOKEN", token: "latest" }],
  ]);
});

it("forgets the saved link in the browser and the worker on sign-out", async () => {
  const postMessage = vi.fn();
  vi.stubGlobal("navigator", {
    serviceWorker: { controller: { postMessage } },
  });
  savePlayerToken("old-link");
  render(<SignOutButton />);
  await act(async () => {
    screen.getByRole("button", { name: "Cerrar sesión" }).click();
    await Promise.resolve();
  });
  expect(getPlayerToken()).toBeNull();
  expect(postMessage.mock.calls).toEqual([
    [{ type: "SET_TOKEN", token: null }],
  ]);
  expect(signOut).toHaveBeenCalledWith({ callbackUrl: "/" });
});

it("retains the browser token when worker messaging fails", async () => {
  vi.stubGlobal("navigator", {
    serviceWorker: { ready: Promise.reject(new Error("not available")) },
  });
  render(<TokenPersistence token="online" />);
  await act(async () => {
    await Promise.resolve();
  });
  expect(getPlayerToken()).toBe("online");
});
