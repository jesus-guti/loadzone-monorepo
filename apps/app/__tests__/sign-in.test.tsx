import { render } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import Page from "../app/(unauthenticated)/sign-in/[[...sign-in]]/page";

// next/font only works through Next's compiler.
vi.mock("@repo/streak-cromo/fonts", () => ({
  cromoInstrument: { variable: "font-cromo-instrument" },
}));

function noop(): void {
  // jsdom has no layout, so there is nothing to listen to
}

test("Sign In Page", () => {
  // jsdom has no matchMedia; the side panel reads it to know if it is visible.
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener: noop,
    removeEventListener: noop,
  }));
  const { container } = render(<Page />);
  expect(container).toBeDefined();
  vi.unstubAllGlobals();
});
