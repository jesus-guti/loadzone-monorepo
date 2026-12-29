// @vitest-environment node

import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Metadata } from "next";
import { resolveIcons } from "next/dist/lib/metadata/resolvers/resolve-icons";
import sharp from "sharp";
import { beforeEach, expect, it, vi } from "vitest";

const LOGO_PATHNAME = "clubs/club-1/logo/1000-logo.png";
const CLUB_ICON_URL = /^\/pwa-icons\/club\/[0-9a-f]{32}\/\d+\.png$/;

const state = vi.hoisted(() => ({
  club: null as { id: string; logoUrl: string | null } | null,
  logo: null as Buffer | null,
}));

vi.mock("../../../packages/storage/node_modules/@vercel/blob", () => ({
  get: (pathname: string) =>
    Promise.resolve(
      state.logo && pathname === LOGO_PATHNAME
        ? {
            statusCode: 200,
            stream: new Blob([new Uint8Array(state.logo)]).stream(),
            blob: { contentType: "image/png", etag: "" },
          }
        : null
    ),
}));
vi.mock("@repo/database", () => ({
  database: { club: { findMany: () => Promise.resolve([state.club]) } },
}));
vi.mock("@/lib/auth-context", () => ({
  getCurrentStaffContext: () =>
    Promise.resolve(state.club && { activeTeam: null, club: state.club }),
}));
vi.mock("@/lib/recommended-setup-facts", () => ({
  loadClubRecommendedSetupFacts: vi.fn(),
}));
vi.mock("@/app/styles.css", () => ({}));
vi.mock("@repo/auth/provider", () => ({ AuthProvider: "div" }));
vi.mock("@repo/design-system", () => ({ DesignSystemProvider: "div" }));
vi.mock("@repo/design-system/lib/fonts", () => ({ fonts: "" }));
vi.mock("@/components/layouts/sidebar", () => ({ GlobalSidebar: "div" }));
vi.mock("@/features/minutes/minutes-banner", () => ({ MinutesBanner: "div" }));

vi.stubEnv("BLOB_READ_WRITE_TOKEN", "private-token");
vi.stubEnv("PWA_ICON_PATH_SECRET", "test-secret");

const rootLayout = await import("@/app/layout");
const staffLayout = await import("@/app/(authenticated)/layout");
const iconRoute = await import(
  "@/app/pwa-icons/[kind]/[hash]/[filename]/route"
);

function publicFile(url: string): Promise<Buffer> {
  return readFile(path.join(import.meta.dirname, "../public", url));
}

async function requestIcon(url: string): Promise<Buffer> {
  if (!url.startsWith("/pwa-icons/")) {
    return publicFile(url);
  }
  const [, , kind = "", hash = "", filename = ""] = url.split("/");
  const response = await iconRoute.GET(
    new Request(`https://app.example.test${url}`),
    { params: Promise.resolve({ kind, hash, filename }) }
  );
  return Buffer.from(await response.arrayBuffer());
}

async function iconLinks(metadata: Metadata) {
  const icons = resolveIcons(metadata.icons);
  const links = [
    ...(icons?.icon ?? []).map(({ url }) => ({ rel: "icon", url })),
    ...(icons?.apple ?? []).map(({ url }) => ({ rel: "apple", url })),
  ];
  return Promise.all(
    links.map(async ({ rel, url }) => {
      const { format, width } = await sharp(
        await requestIcon(url.toString())
      ).metadata();
      return { rel, url, format, width };
    })
  );
}

async function staffPageMetadata(): Promise<Metadata> {
  return { ...rootLayout.metadata, ...(await staffLayout.generateMetadata()) };
}

const loadZoneIcons = [
  { rel: "icon", url: "/icon-192.png", format: "png", width: 192 },
  { rel: "apple", url: "/apple-touch-icon.png", format: "png", width: 180 },
];

beforeEach(() => {
  state.club = null;
});

it("links the LoadZone icons on logged-out pages", async () => {
  expect(await iconLinks(rootLayout.metadata)).toEqual(loadZoneIcons);
});

it("links the LoadZone icons on staff pages without a session", async () => {
  expect(await iconLinks(await staffPageMetadata())).toEqual(loadZoneIcons);
});

it("links the LoadZone icons when the club has no logo", async () => {
  state.club = { id: "club-1", logoUrl: null };

  expect(await iconLinks(await staffPageMetadata())).toEqual(loadZoneIcons);
});

it("links the club icons when the club has a logo", async () => {
  state.club = {
    id: "club-1",
    logoUrl: `/api/blob?pathname=${encodeURIComponent(LOGO_PATHNAME)}`,
  };
  state.logo = await sharp({
    create: { width: 64, height: 64, channels: 3, background: "#0000ff" },
  })
    .png()
    .toBuffer();

  const url = expect.stringMatching(CLUB_ICON_URL);
  expect(await iconLinks(await staffPageMetadata())).toEqual([
    { rel: "icon", url, format: "png", width: 192 },
    { rel: "apple", url, format: "png", width: 180 },
  ]);
});

it("serves /favicon.ico for responses that carry no icon link", async () => {
  const favicon = await publicFile("/favicon.ico");
  const count = favicon.readUInt16LE(4);
  const widths = await Promise.all(
    Array.from({ length: count }, async (_, index) => {
      const entry = 6 + index * 16;
      const size = favicon.readUInt32LE(entry + 8);
      const offset = favicon.readUInt32LE(entry + 12);
      const image = sharp(favicon.subarray(offset, offset + size));
      return (await image.metadata()).width;
    })
  );

  expect(widths).toEqual([16, 32, 48]);
});
