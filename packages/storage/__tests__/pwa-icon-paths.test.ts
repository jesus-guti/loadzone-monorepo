import { describe, expect, it } from "vitest";
import {
  LOADZONE_PWA_ICON_URLS,
  pwaIconObjectPath,
  pwaIconOpaqueHash,
  pwaIconPublicUrl,
  resolvePwaIconUrls,
} from "../pwa-icon-paths";

const MASKABLE_512_PATTERN = /512-maskable\.png$/;
const SECRET = "test-pwa-secret";
const BASE = "https://example.public.blob.vercel-storage.com";
const CLUB_LOGO = "/api/blob?pathname=clubs%2Fclub_abc%2Flogo%2F1000-logo.png";

function clubIcon192(logoUrl: string): string {
  return resolvePwaIconUrls({
    team: null,
    club: { id: "club_abc", logoUrl },
    secret: SECRET,
    publicBaseUrl: BASE,
  }).urls.icon192;
}

describe("logo version in the icon URL", () => {
  it("changes when the club uploads another logo", () => {
    expect(clubIcon192(CLUB_LOGO)).toBe(
      `${BASE}/pwa-icons/c/0b0a408053faaef1daceb2867f5eb3ec/192.png`
    );
    expect(clubIcon192(CLUB_LOGO.replace("1000", "2000"))).toBe(
      `${BASE}/pwa-icons/c/4dcfcb4f7bcb45bfc53e55b94e23180f/192.png`
    );
  });

  it.each([
    ["staff thumbnail", `${CLUB_LOGO}&variant=thumb`],
    ["storage path", "clubs/club_abc/logo/1000-logo.png"],
  ])("is the same for the %s of one logo", (_, logoUrl) => {
    expect(clubIcon192(logoUrl)).toBe(
      `${BASE}/pwa-icons/c/0b0a408053faaef1daceb2867f5eb3ec/192.png`
    );
  });
});

describe("pwa icon opaque paths", () => {
  it("builds public URLs without raw entity ids", () => {
    const hash = pwaIconOpaqueHash("club", "club_abc", CLUB_LOGO, SECRET);
    const url = pwaIconPublicUrl(BASE, "club", hash, "192.png");

    expect(url).toBe(`${BASE}/pwa-icons/c/${hash}/192.png`);
    expect(url).not.toContain("club_abc");
    expect(pwaIconObjectPath("team", hash, "512-maskable.png")).toBe(
      `pwa-icons/t/${hash}/512-maskable.png`
    );
  });

  it("strips a trailing slash from the public base URL", () => {
    const hash = pwaIconOpaqueHash("club", "club_abc", CLUB_LOGO, SECRET);
    expect(pwaIconPublicUrl(`${BASE}/`, "club", hash, "180.png")).toBe(
      `${BASE}/pwa-icons/c/${hash}/180.png`
    );
  });
});

describe("resolvePwaIconUrls cascade", () => {
  it("prefers Team when Team.logoUrl is set", () => {
    const resolved = resolvePwaIconUrls({
      team: {
        id: "team_xyz",
        logoUrl: "/api/blob?pathname=teams%2Fx%2Flogo.png",
      },
      club: {
        id: "club_abc",
        logoUrl: "/api/blob?pathname=clubs%2Fa%2Flogo.png",
      },
      secret: SECRET,
      publicBaseUrl: BASE,
    });

    expect(resolved.source).toBe("team");
    expect(resolved.urls.icon192).toContain("/pwa-icons/t/");
  });

  it("uses Club when Team has no logo", () => {
    const resolved = resolvePwaIconUrls({
      team: { id: "team_xyz", logoUrl: null },
      club: {
        id: "club_abc",
        logoUrl: "/api/blob?pathname=clubs%2Fa%2Flogo.png",
      },
      secret: SECRET,
      publicBaseUrl: BASE,
    });

    expect(resolved.source).toBe("club");
    expect(resolved.urls.appleTouch).toContain("/pwa-icons/c/");
    expect(resolved.urls.icon512Maskable).toMatch(MASKABLE_512_PATTERN);
  });

  it("falls back to LoadZone static paths when no org logo is set", () => {
    const resolved = resolvePwaIconUrls({
      team: { id: "team_xyz", logoUrl: null },
      club: { id: "club_abc", logoUrl: null },
      secret: SECRET,
      publicBaseUrl: BASE,
    });

    expect(resolved).toEqual({
      source: "loadzone",
      urls: LOADZONE_PWA_ICON_URLS,
    });
  });

  it("falls back to LoadZone when HMAC env is missing", () => {
    const resolved = resolvePwaIconUrls({
      team: null,
      club: { id: "club_abc", logoUrl: "logo" },
      secret: undefined,
      publicBaseUrl: BASE,
    });

    expect(resolved.source).toBe("loadzone");
  });
});
