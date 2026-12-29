// @vitest-environment jsdom
import { cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SignInCollage } from "./sign-in-collage";

// next/font only works through Next's compiler; the panel just needs the class.
vi.mock("@repo/streak-cromo/fonts", () => ({
  cromoInstrument: { variable: "font-cromo-instrument" },
}));

const HIDDEN_FROM_LG_UP = /\bhidden\b.*\blg:block\b/;
const SCENE_LOAD_TIMEOUT_MS = 15_000;
const FOCUSABLE = "a, button, input, select, textarea, [tabindex]";

function noop(): void {
  // jsdom has no layout, so there is nothing to observe or listen to
}

class StaticResizeObserver {
  observe = noop;
  unobserve = noop;
  disconnect = noop;
}

function mockViewport({ wide }: { readonly wide: boolean }): void {
  vi.stubGlobal(
    "matchMedia",
    (query: string) =>
      ({
        matches: query.includes("min-width") ? wide : false,
        addEventListener: noop,
        removeEventListener: noop,
      }) as unknown as MediaQueryList
  );
  vi.stubGlobal("ResizeObserver", StaticResizeObserver);
}

beforeEach(() => mockViewport({ wide: false }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("SignInCollage", () => {
  it("is hidden from assistive tech and inert, so the form keeps focus", () => {
    const { container } = render(<SignInCollage />);
    const root = container.firstElementChild;

    expect(root?.getAttribute("aria-hidden")).toBe("true");
    expect(root?.hasAttribute("inert")).toBe(true);
    expect(root?.querySelectorAll(FOCUSABLE)).toHaveLength(0);
  });

  it("stays hidden below the lg breakpoint", () => {
    const { container } = render(<SignInCollage />);

    expect(container.firstElementChild?.className).toMatch(HIDDEN_FROM_LG_UP);
  });

  it("does not load the product scene while the panel is hidden", () => {
    const { container } = render(<SignInCollage />);

    expect(container.querySelector(".cromo-root")).toBeNull();
  });

  it(
    "shows the real cromo, load comparison and injury figure on wide screens",
    async () => {
      mockViewport({ wide: true });
      const { container } = render(<SignInCollage />);
      const root = container.firstElementChild;

      await waitFor(
        () => expect(container.querySelector(".cromo-root")).not.toBeNull(),
        { timeout: SCENE_LOAD_TIMEOUT_MS }
      );
      expect(
        container.querySelector("[data-streak-cromo-tier]")
      ).not.toBeNull();
      expect(container.querySelectorAll('tbody th[scope="row"]')).toHaveLength(
        12
      );
      expect(container.querySelector("tfoot")?.textContent).toContain(
        "Media del equipo"
      );
      expect(
        container.querySelector('img[alt="Silueta frente"]')
      ).not.toBeNull();

      // The real components bring buttons along; inert keeps them unreachable.
      const buttons = [...container.querySelectorAll(FOCUSABLE)];
      expect(buttons.length).toBeGreaterThan(0);
      for (const button of buttons) {
        expect(button.closest("[inert]")).toBe(root);
      }
    },
    SCENE_LOAD_TIMEOUT_MS
  );
});
