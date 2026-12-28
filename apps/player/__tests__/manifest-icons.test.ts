import { expect, it, vi } from "vitest";

const club = vi.hoisted(() => ({ id: "club-1", logoUrl: "" }));

vi.mock("@repo/database", () => ({
  database: {
    player: {
      findUnique: () =>
        Promise.resolve({ team: { id: "team-1", logoUrl: null, club } }),
    },
  },
}));
vi.stubEnv("PWA_ICON_PATH_SECRET", "test-pwa-secret");
vi.stubEnv("PWA_BLOB_PUBLIC_BASE_URL", "https://icons.example.test");

const { GET } = await import("@/app/manifest.json/route");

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

it("serves icons versioned by the current club logo", async () => {
  const folder = "https://icons.example.test/pwa-icons/c";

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
