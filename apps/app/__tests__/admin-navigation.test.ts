import { describe, expect, it } from "vitest";
import {
  dashboardNavItem,
  mobileOverflowNavigation,
  mobilePrimaryNavigation,
  operationalNavigation,
} from "@/lib/admin-navigation";

describe("dashboard navigation", () => {
  it("lists Dashboard in the operational nav and in Más, not in the mobile footer", () => {
    expect(operationalNavigation[0]).toBe(dashboardNavItem);
    expect(dashboardNavItem).toMatchObject({
      href: "/dashboard",
      label: "Dashboard",
    });
    expect(mobilePrimaryNavigation.map((item) => item.href)).toEqual([
      "/wellness",
      "/sessions",
      "/carga",
    ]);
    expect(mobileOverflowNavigation.map((item) => item.href)).toContain(
      "/dashboard"
    );
    expect(mobilePrimaryNavigation.map((item) => item.href)).not.toContain(
      "/dashboard"
    );
  });
});
