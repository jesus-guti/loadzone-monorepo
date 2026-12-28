import sharp from "sharp";
import { expect, it, vi } from "vitest";

const club = vi.hoisted(() => ({ id: "club-1", logoUrl: "" }));
const blobs = vi.hoisted(() => new Map<string, Buffer>());

vi.mock("../../../packages/storage/node_modules/server-only", () => ({}));
vi.mock("../../../packages/storage/node_modules/@vercel/blob", () => ({
  get: (pathname: string) => {
    const stored = blobs.get(pathname);
    return Promise.resolve(
      stored
        ? {
            statusCode: 200,
            stream: new Blob([new Uint8Array(stored)]).stream(),
            blob: { contentType: "image/png", etag: "" },
          }
        : null
    );
  },
}));
vi.mock("@repo/database", () => ({
  database: {
    player: {
      findUnique: () =>
        Promise.resolve({ team: { id: "team-1", logoUrl: null, club } }),
    },
    club: { findMany: () => Promise.resolve([club]) },
  },
}));
vi.stubEnv("BLOB_READ_WRITE_TOKEN", "private-token");
vi.stubEnv("PWA_ICON_PATH_SECRET", "test-pwa-secret");

const { GET } = await import("@/app/manifest.json/route");
const iconRoute = await import(
  "@/app/pwa-icons/[kind]/[hash]/[filename]/route"
);

async function manifestIcons(logoUrl: string): Promise<string[]> {
  club.logoUrl = logoUrl;
  const response = await GET(
    new Request(
      "https://player.example.test/manifest.json?token=c123456789012345678901234"
    )
  );
  const manifest = await response.json();
  return manifest.icons.map((icon: { src: string }) => icon.src);
}

async function requestIcon(src: string) {
  const [, , kind = "", hash = "", filename = ""] = src.split("/");
  const response = await iconRoute.GET(
    new Request(`https://player.example.test${src}`),
    { params: Promise.resolve({ kind, hash, filename }) }
  );
  const { format, width } = await sharp(
    await response.arrayBuffer()
  ).metadata();
  return { status: response.status, format, width };
}

it("serves every icon of an existing club whose icons were never generated", async () => {
  blobs.set(
    "clubs/club-1/logo/1000-logo.png",
    await sharp({
      create: { width: 64, height: 64, channels: 3, background: "#0000ff" },
    })
      .png()
      .toBuffer()
  );

  const icons = await manifestIcons(
    "/api/blob?pathname=clubs%2Fclub-1%2Flogo%2F1000-logo.png"
  );

  expect(await Promise.all(icons.map(requestIcon))).toEqual([
    { status: 200, format: "png", width: 192 },
    { status: 200, format: "png", width: 512 },
    { status: 200, format: "png", width: 512 },
  ]);
});

it("serves icons versioned by the current club logo", async () => {
  const folder = "/pwa-icons/club";

  expect(
    await manifestIcons(
      "/api/blob?pathname=clubs%2Fclub-1%2Flogo%2F1000-logo.png"
    )
  ).toEqual([
    `${folder}/7a897cf60e3c83b6ba08f134f4679fba/192.png`,
    `${folder}/7a897cf60e3c83b6ba08f134f4679fba/512.png`,
    `${folder}/7a897cf60e3c83b6ba08f134f4679fba/512-maskable.png`,
  ]);
  expect(
    await manifestIcons(
      "/api/blob?pathname=clubs%2Fclub-1%2Flogo%2F2000-logo.png"
    )
  ).toEqual([
    `${folder}/ad66b4f4823a58374e23217588243b68/192.png`,
    `${folder}/ad66b4f4823a58374e23217588243b68/512.png`,
    `${folder}/ad66b4f4823a58374e23217588243b68/512-maskable.png`,
  ]);
});
