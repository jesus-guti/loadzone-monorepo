// @vitest-environment jsdom
import { SidebarProvider } from "@repo/design-system/components/sidebar";
import {
  cleanup,
  createEvent,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import type { ComponentProps } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { GlobalSidebar } from "@/components/layouts/sidebar";
import { EMPTY_RECOMMENDED_SETUP_FACTS } from "@/lib/recommended-setup";

const EXTERNAL_LOAD_NAME = /Carga externa/;
const EXTERNAL_LOAD_SOON_NAME = /^Carga externa\s*pronto$/;

const router = vi.hoisted(() => ({ prefetch: vi.fn(), push: vi.fn() }));

vi.mock("next/navigation", () => ({
  usePathname: () => "/carga",
  useRouter: () => router,
}));
vi.mock("@/features/primeros-pasos", () => ({
  PrimerosPasosPanel: () => null,
}));
vi.mock("@/components/layouts/sidebar-user-menu", () => ({
  SidebarUserMenu: () => null,
}));
vi.mock("@/components/layouts/team-branding", () => ({
  TeamBranding: () => null,
}));
vi.mock("@/components/layouts/mobile-bottom-nav", () => ({
  MobileBottomNav: () => null,
}));
vi.mock("@/components/layouts/operational-route-memory", () => ({
  OperationalRouteMemory: () => null,
}));

const STAFF_CONTEXT: ComponentProps<typeof GlobalSidebar>["staffContext"] = {
  activeSeason: null,
  activeTeam: null,
  activeTeamSeasons: [],
  canCreateTeam: false,
  club: null,
  platformRole: "USER",
  role: "STAFF",
  teams: [],
};

beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  render(
    <SidebarProvider>
      <GlobalSidebar
        recommendedSetupFacts={EMPTY_RECOMMENDED_SETUP_FACTS}
        staffContext={STAFF_CONTEXT}
        userId="user-1"
      >
        contenido
      </GlobalSidebar>
    </SidebarProvider>
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("links Carga interna to /carga as the active entry", () => {
  const link = screen.getByRole("link", { name: "Carga interna" });

  expect(link.getAttribute("href")).toBe("/carga");
  expect(link.hasAttribute("data-active")).toBe(true);
});

it("offers Carga externa as a focusable button that goes nowhere", () => {
  const soon = screen.getByRole("button", { name: EXTERNAL_LOAD_SOON_NAME });

  expect(soon.getAttribute("aria-disabled")).toBe("true");
  expect(soon.getAttribute("type")).toBe("button");
  expect(soon.getAttribute("href")).toBeNull();
  expect(screen.queryByRole("link", { name: EXTERNAL_LOAD_NAME })).toBeNull();

  soon.focus();
  expect(document.activeElement).toBe(soon);

  const click = createEvent.click(soon);
  fireEvent(soon, click);
  fireEvent.keyDown(soon, { key: "Enter" });
  expect(router.push).not.toHaveBeenCalled();
  expect(screen.getByText("contenido")).toBeTruthy();
});

it("starts open and folds the Carga entries", () => {
  const trigger = screen.getByRole("button", { name: "Carga" });
  expect(trigger.getAttribute("aria-expanded")).toBe("true");

  fireEvent.click(trigger);

  expect(trigger.getAttribute("aria-expanded")).toBe("false");
  expect(screen.queryByRole("link", { name: "Carga interna" })).toBeNull();
});
