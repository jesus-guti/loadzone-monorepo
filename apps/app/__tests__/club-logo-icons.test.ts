// @vitest-environment node

import sharp from "sharp";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const PUBLIC_BASE_URL = "https://icons.example.test";

const state = vi.hoisted(() => ({
  club: { id: "club-1", name: "Club", logoUrl: null as string | null },
  blobs: new Map<string, Buffer>(),
  publicStoreDown: false,
}));

vi.mock("../../../packages/storage/node_modules/@vercel/blob", () => ({
  put: async (
    pathname: string,
    body: File | Buffer,
    options: { access: string; allowOverwrite?: boolean }
  ) => {
    if (options.access === "public" && state.publicStoreDown) {
      throw new Error("Public store unavailable");
    }
    if (state.blobs.has(pathname) && !options.allowOverwrite) {
      throw new Error("This blob already exists");
    }
    state.blobs.set(
      pathname,
      body instanceof File ? Buffer.from(await body.arrayBuffer()) : body
    );
    return { pathname, url: `https://blob.example.test/${pathname}`, etag: "" };
  },
  del: (pathname: string) => {
    state.blobs.delete(pathname);
    return Promise.resolve();
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/auth-context", () => ({
  getCurrentStaffContext: () =>
    Promise.resolve({
      activeTeam: { id: "team-1", logoUrl: null },
      canCreateTeam: true,
      club: {
        ...state.club,
        logoUrl: state.club.logoUrl && `${state.club.logoUrl}&variant=thumb`,
      },
    }),
}));
vi.mock("@repo/database", () => ({
  database: {
    club: {
      findUnique: () => Promise.resolve({ ...state.club }),
      update: ({ data }: { data: { logoUrl: string | null } }) => {
        state.club.logoUrl = data.logoUrl;
        return Promise.resolve(state.club);
      },
    },
  },
}));
vi.mock("@repo/database/bootstrap", () => ({
  ensureBaseFormTemplates: vi.fn(),
}));

vi.stubEnv("BLOB_READ_WRITE_TOKEN", "private-token");
vi.stubEnv("PWA_BLOB_READ_WRITE_TOKEN", "public-token");
vi.stubEnv("PWA_BLOB_PUBLIC_BASE_URL", PUBLIC_BASE_URL);
vi.stubEnv("PWA_ICON_PATH_SECRET", "test-secret");

const { clearClubBrandingLogo, updateClubBranding } = await import(
  "@/features/settings/actions/team-settings"
);
const { GET } = await import("@/app/manifest.json/route");

function crest(background: string): Promise<Buffer> {
  return sharp({
    create: { width: 64, height: 64, channels: 3, background },
  })
    .png()
    .toBuffer();
}

async function uploadLogo(background: string) {
  const png = await crest(background);
  const form = new FormData();
  form.set(
    "file",
    new File([new Uint8Array(png)], "logo.png", { type: "image/png" })
  );
  return updateClubBranding(form);
}

async function installedIcon() {
  const manifest = await (await GET()).json();
  const { src } = manifest.icons[0];
  const icon = state.blobs.get(src.replace(`${PUBLIC_BASE_URL}/`, ""));
  if (!icon) {
    return { src, center: null };
  }
  const { data } = await sharp(icon)
    .extract({ left: 96, top: 96, width: 1, height: 1 })
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { src, center: [...data] };
}

beforeEach(() => {
  state.club.logoUrl = null;
  state.blobs.clear();
  state.publicStoreDown = false;
  let now = 1_800_000_000_000;
  vi.spyOn(Date, "now").mockImplementation(() => {
    now += 1000;
    return now;
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

it("serves the crest of an existing club whose icons were never generated", async () => {
  state.blobs.set("clubs/club-1/logo/1000-logo.png", await crest("#0000ff"));
  state.club.logoUrl =
    "/api/blob?pathname=clubs%2Fclub-1%2Flogo%2F1000-logo.png";

  expect((await installedIcon()).center).toEqual([0, 0, 255]);
});

it("serves the new crest under a new URL after the logo is replaced", async () => {
  await uploadLogo("#ff0000");
  const first = await installedIcon();
  expect(first.center).toEqual([255, 0, 0]);

  await uploadLogo("#0000ff");
  const second = await installedIcon();
  expect(second.center).toEqual([0, 0, 255]);
  expect(second.src).not.toBe(first.src);
});

it("removes the icons of a replaced or cleared logo", async () => {
  await uploadLogo("#ff0000");
  await uploadLogo("#0000ff");
  const icons = () =>
    [...state.blobs.keys()].filter((path) => path.startsWith("pwa-icons/"));
  expect(icons()).toHaveLength(4);

  await clearClubBrandingLogo();
  expect(icons()).toEqual([]);
  expect((await installedIcon()).src).toBe("/icon-192.png");
});

it("keeps the previous logo and icons when the new icons cannot be published", async () => {
  vi.spyOn(console, "error").mockReturnValue(undefined);
  await uploadLogo("#ff0000");
  const before = await installedIcon();
  const logoUrl = state.club.logoUrl;
  const storedFiles = [...state.blobs.keys()];

  state.publicStoreDown = true;
  await expect(uploadLogo("#0000ff")).resolves.toEqual({
    success: false,
    error: "No se pudo actualizar el logo del club.",
  });

  expect(state.club.logoUrl).toBe(logoUrl);
  expect(await installedIcon()).toEqual(before);
  expect([...state.blobs.keys()]).toEqual(storedFiles);
});
