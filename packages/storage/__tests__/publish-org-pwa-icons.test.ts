import { beforeEach, describe, expect, it, vi } from "vitest";

const putMock = vi.fn();
const delMock = vi.fn();
const CLUB = {
  kind: "club",
  entityId: "club_abc",
  logoUrl: "clubs/club_abc/logo/1000-logo.png",
} as const;
const TEAM = {
  kind: "team",
  entityId: "team_xyz",
  logoUrl: "teams/team_xyz/logo/1000-logo.png",
} as const;

vi.mock("@vercel/blob", () => ({
  put: (...args: unknown[]) => putMock(...args),
  del: (...args: unknown[]) => delMock(...args),
}));

vi.mock("../keys", () => ({
  keys: () => ({
    PWA_BLOB_READ_WRITE_TOKEN: "pwa-public-token",
    PWA_ICON_PATH_SECRET: "test-pwa-secret",
  }),
}));

vi.mock("../pwa-icon-generate", () => ({
  generateOrgPwaIcons: vi.fn(async () => [
    { filename: "180.png", body: Buffer.from("180") },
    { filename: "192.png", body: Buffer.from("192") },
    { filename: "512.png", body: Buffer.from("512") },
    { filename: "512-maskable.png", body: Buffer.from("mask") },
  ]),
}));

describe("publishOrgPwaIcons / deleteOrgPwaIcons", () => {
  beforeEach(() => {
    putMock.mockReset();
    delMock.mockReset();
    putMock.mockResolvedValue({
      pathname: "pwa-icons/c/hash/192.png",
      url: "https://example.public.blob.vercel-storage.com/pwa-icons/c/hash/192.png",
    });
    delMock.mockResolvedValue(undefined);
  });

  it("publishes Club variants under pwa-icons/c/{hash}/", async () => {
    const { publishOrgPwaIcons } = await import("../pwa-icon-publish");
    const { pwaIconOpaqueHash } = await import("../pwa-icon-paths");

    await publishOrgPwaIcons(CLUB, Buffer.from("logo"));

    const hash = pwaIconOpaqueHash(
      CLUB.kind,
      CLUB.entityId,
      CLUB.logoUrl,
      "test-pwa-secret"
    );
    const pathnames = putMock.mock.calls.map((call) => call[0]);
    expect(pathnames).toEqual([
      `pwa-icons/c/${hash}/180.png`,
      `pwa-icons/c/${hash}/192.png`,
      `pwa-icons/c/${hash}/512.png`,
      `pwa-icons/c/${hash}/512-maskable.png`,
    ]);
  });

  it("publishes Team variants under pwa-icons/t/{hash}/", async () => {
    const { publishOrgPwaIcons } = await import("../pwa-icon-publish");
    const { pwaIconOpaqueHash } = await import("../pwa-icon-paths");

    await publishOrgPwaIcons(TEAM, Buffer.from("logo"));

    const hash = pwaIconOpaqueHash(
      TEAM.kind,
      TEAM.entityId,
      TEAM.logoUrl,
      "test-pwa-secret"
    );
    const pathnames = putMock.mock.calls.map((call) => call[0]);
    expect(
      pathnames.every((pathname: string) =>
        pathname.startsWith(`pwa-icons/t/${hash}/`)
      )
    ).toBe(true);
  });

  it("attempts every icon and reports failed deletions together", async () => {
    const { deleteOrgPwaIcons } = await import("../pwa-icon-publish");
    const unavailable = new Error("unavailable");
    delMock.mockRejectedValueOnce(unavailable);
    await expect(deleteOrgPwaIcons(CLUB)).rejects.toMatchObject({
      errors: [unavailable],
    });
    expect(delMock.mock.calls.map(([path]) => path.split("/").at(-1))).toEqual([
      "180.png",
      "192.png",
      "512.png",
      "512-maskable.png",
    ]);
  });

  it("deletes Team public objects under the HMAC path", async () => {
    const { deleteOrgPwaIcons } = await import("../pwa-icon-publish");
    const { pwaIconOpaqueHash } = await import("../pwa-icon-paths");

    await deleteOrgPwaIcons(TEAM);

    const hash = pwaIconOpaqueHash(
      TEAM.kind,
      TEAM.entityId,
      TEAM.logoUrl,
      "test-pwa-secret"
    );
    expect(delMock).toHaveBeenCalledTimes(4);
    expect(delMock.mock.calls[0]?.[0]).toBe(`pwa-icons/t/${hash}/180.png`);
  });
});
