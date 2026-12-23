import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { usePrimerosPasosChrome } from "@/features/primeros-pasos/hooks/use-primeros-pasos-chrome";
import {
  readPrimerosPasosLastCompletedCount,
  writePrimerosPasosLastCompletedCount,
} from "@/features/primeros-pasos/lib/auto-hide";
import {
  readVolverMemory,
  rememberOperationalPath,
} from "@/lib/settings-volver";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
  sessionStorage.clear();
});

it("keeps the setup panel usable when storage is blocked", () => {
  const blocked = () => {
    throw new DOMException("Blocked", "SecurityError");
  };
  vi.stubGlobal("localStorage", { getItem: blocked, setItem: blocked });
  const { result, rerender } = renderHook(
    (club: string) => usePrimerosPasosChrome("user", club),
    { initialProps: "one" }
  );
  expect(result.current.chrome).toBe("expanded");
  act(() => result.current.setChrome("minimized"));
  expect(result.current.chrome).toBe("minimized");
  expect(writePrimerosPasosLastCompletedCount("user", "one", 4)).toBe(false);
  expect(readPrimerosPasosLastCompletedCount("user", "one")).toBeNull();
  rerender("two");
  expect(result.current.chrome).toBe("expanded");
});

it("restores each club's own setup preference", () => {
  const { result, rerender } = renderHook(
    (club: string) => usePrimerosPasosChrome("user", club),
    { initialProps: "one" }
  );
  act(() => result.current.setChrome("minimized"));
  rerender("two");
  act(() => result.current.setChrome("dismissed"));
  rerender("one");
  expect(result.current.chrome).toBe("minimized");
});

it("falls back to Wellness when session storage is blocked", () => {
  const blocked = () => {
    throw new DOMException("Blocked", "SecurityError");
  };
  vi.stubGlobal("sessionStorage", { getItem: blocked, setItem: blocked });
  rememberOperationalPath("/players");
  expect(readVolverMemory()).toEqual({ href: "/wellness", label: "Wellness" });
});
