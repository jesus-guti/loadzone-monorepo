import { LOADZONE_PWA_ICON_URLS } from "@repo/storage/pwa-icon-paths";
import { beforeEach, describe, expect, it, vi } from "vitest";

const getCurrentStaffContext = vi.fn();

vi.mock("@/lib/auth-context", () => ({
  getCurrentStaffContext: () => getCurrentStaffContext(),
}));
vi.mock("@/env", () => ({
  env: {
    PWA_ICON_PATH_SECRET: "test-secret",
    PWA_BLOB_PUBLIC_BASE_URL: "https://blob.example.test",
  },
}));

const { resolveCurrentStaffPwaIcons } = await import("@/lib/pwa-icons");
const { GET } = await import("@/app/manifest.json/route");

const team = (logoUrl: string | null) => ({ id: "team-1", logoUrl });
const club = (logoUrl: string | null) => ({ id: "club-1", logoUrl });

describe("staff PWA icons", () => {
  beforeEach(() => {
    getCurrentStaffContext.mockReset();
  });

  it("uses the active team icon when the team has a logo", async () => {
    getCurrentStaffContext.mockResolvedValue({
      activeTeam: team("https://x/team.png"),
      club: club("https://x/club.png"),
    });
    const icons = await resolveCurrentStaffPwaIcons();
    expect(icons.appleTouch).toContain("/pwa-icons/t/");
    expect(icons.icon192).toContain("/pwa-icons/t/");
  });

  it("falls back to the club icon when only the club has a logo", async () => {
    getCurrentStaffContext.mockResolvedValue({
      activeTeam: team(null),
      club: club("https://x/club.png"),
    });
    const icons = await resolveCurrentStaffPwaIcons();
    expect(icons.appleTouch).toContain("/pwa-icons/c/");
  });

  it("falls back to LoadZone when neither has a logo", async () => {
    getCurrentStaffContext.mockResolvedValue({
      activeTeam: team(null),
      club: club(null),
    });
    expect(await resolveCurrentStaffPwaIcons()).toEqual(LOADZONE_PWA_ICON_URLS);
  });

  it("serves a manifest with LoadZone icons when there is no session", async () => {
    getCurrentStaffContext.mockResolvedValue(null);
    const response = await GET();
    expect(response.status).toBe(200);
    const manifest = await response.json();
    expect(manifest.name).toBe("LoadZone");
    expect(manifest.icons.map((icon: { src: string }) => icon.src)).toEqual([
      "/icon-192.png",
      "/icon-512.png",
      "/icon-512.png",
    ]);
  });

  it("serves LoadZone icons when the staff lookup fails", async () => {
    getCurrentStaffContext.mockRejectedValue(new Error("db down"));
    expect(await resolveCurrentStaffPwaIcons()).toEqual(LOADZONE_PWA_ICON_URLS);
  });
});
