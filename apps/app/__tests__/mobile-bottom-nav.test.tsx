import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { MobileBottomNav } from "@/components/layouts/mobile-bottom-nav";

vi.mock("next/navigation", () => ({ usePathname: () => "/dashboard" }));
vi.mock("@repo/design-system/components/sidebar", () => ({
  useSidebar: () => ({ toggleSidebar: vi.fn() }),
}));
vi.mock("@/components/layouts/app-shell-context", () => ({
  useAppShell: () => ({ platformRole: "USER" }),
}));
vi.mock("@/components/layouts/active-season-switcher", () => ({
  ActiveSeasonSwitcher: () => null,
}));

afterEach(cleanup);

it("renders three daily links and opens Dashboard from Más", async () => {
  render(<MobileBottomNav />);
  const nav = within(screen.getByRole("navigation"));
  expect(
    nav.getAllByRole("link").map((link) => link.getAttribute("href"))
  ).toEqual(["/wellness", "/sessions", "/carga"]);
  fireEvent.click(nav.getByRole("button", { name: "Más" }));
  const overflow = within(await screen.findByRole("dialog", { name: "Más" }));
  expect(
    overflow.getByRole("link", { name: "Dashboard" }).getAttribute("href")
  ).toBe("/dashboard");
  expect(overflow.queryByRole("link", { name: "Clubes" })).toBeNull();
});
