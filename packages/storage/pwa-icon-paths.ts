import { createHmac } from "node:crypto";
import { toBlobDeleteTarget } from "./shared";

export type PwaIconKind = "club" | "team";

export const LOADZONE_PWA_ICON_URLS = {
  appleTouch: "/apple-touch-icon.png",
  icon192: "/icon-192.png",
  icon512: "/icon-512.png",
  icon512Maskable: "/icon-512.png",
} as const;

export type PwaIconUrls = {
  readonly appleTouch: string;
  readonly icon192: string;
  readonly icon512: string;
  readonly icon512Maskable: string;
};

export function pwaIconLinks(icons: PwaIconUrls) {
  return {
    icon: [{ url: icons.icon192, sizes: "192x192", type: "image/png" }],
    apple: [{ url: icons.appleTouch, sizes: "180x180", type: "image/png" }],
  };
}

export type PwaIconSource = "team" | "club" | "loadzone";

export function pwaIconOpaqueHash(
  kind: PwaIconKind,
  entityId: string,
  logoUrl: string,
  secret: string
): string {
  return createHmac("sha256", secret.trim())
    .update(`${kind}:${entityId}:${toBlobDeleteTarget(logoUrl)}`)
    .digest("hex")
    .slice(0, 32);
}

function brandedPwaIconUrls(
  kind: PwaIconKind,
  opaqueHash: string
): PwaIconUrls {
  const folder = `/pwa-icons/${kind}/${opaqueHash}`;
  return {
    appleTouch: `${folder}/180.png`,
    icon192: `${folder}/192.png`,
    icon512: `${folder}/512.png`,
    icon512Maskable: `${folder}/512-maskable.png`,
  };
}

export type OrgLogoRef = {
  readonly id: string;
  readonly logoUrl: string | null;
};

export function resolvePwaIconUrls(input: {
  readonly team: OrgLogoRef | null;
  readonly club: OrgLogoRef | null;
  readonly secret: string | undefined;
}): { source: PwaIconSource; urls: PwaIconUrls } {
  const { secret } = input;

  if (!secret) {
    return { source: "loadzone", urls: LOADZONE_PWA_ICON_URLS };
  }

  if (input.team?.logoUrl) {
    return {
      source: "team",
      urls: brandedPwaIconUrls(
        "team",
        pwaIconOpaqueHash("team", input.team.id, input.team.logoUrl, secret)
      ),
    };
  }

  if (input.club?.logoUrl) {
    return {
      source: "club",
      urls: brandedPwaIconUrls(
        "club",
        pwaIconOpaqueHash("club", input.club.id, input.club.logoUrl, secret)
      ),
    };
  }

  return { source: "loadzone", urls: LOADZONE_PWA_ICON_URLS };
}
