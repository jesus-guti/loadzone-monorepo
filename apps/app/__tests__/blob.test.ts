import { NextRequest } from "next/server";
import { beforeEach, expect, it, vi } from "vitest";
import { GET } from "@/app/api/blob/route";

const { currentUser, getPrivateImage, findMembership, findPlayer } = vi.hoisted(
  () => ({
    currentUser: vi.fn(),
    getPrivateImage: vi.fn(),
    findMembership: vi.fn(),
    findPlayer: vi.fn(),
  })
);

vi.mock("@repo/auth/server", () => ({ currentUser }));
vi.mock("@repo/storage", () => ({ getPrivateImage }));
vi.mock("@repo/database", () => ({
  database: {
    membership: { findUnique: findMembership },
    player: { findUnique: findPlayer },
  },
}));
vi.mock("@/lib/auth-context", () => ({
  getCurrentStaffContext: () => ({
    club: { id: "club-a" },
    teams: [{ id: "team-a" }],
  }),
}));

function request(pathname: string, etag?: string) {
  const query = new URLSearchParams({ pathname, variant: "thumb" });
  return new NextRequest(`http://localhost/api/blob?${query}`, {
    headers: etag ? { "if-none-match": etag } : undefined,
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  currentUser.mockResolvedValue({ id: "staff-a" });
  findMembership.mockImplementation(({ where: { userId_clubId } }) =>
    userId_clubId.clubId === "club-a" && userId_clubId.userId === "colleague-a"
      ? { id: "membership-a" }
      : null
  );
  findPlayer.mockImplementation(({ where }) =>
    where.id === "player-a" &&
    where.teamId === "team-a" &&
    where.team.clubId === "club-a"
      ? { id: "player-a" }
      : null
  );
  getPrivateImage.mockResolvedValue({
    status: 200,
    body: "image",
    etag: '"photo"',
    contentType: "image/webp",
    degraded: false,
  });
});

it.each([
  "clubs/club-a/logo/crest.png",
  "teams/team-a/logo/crest.png",
  "clubs/club-a/users/staff-a/profile/photo.webp",
  "clubs/club-a/users/colleague-a/profile/photo.webp",
  "users/staff-a/profile/photo.webp",
  "teams/team-a/players/player-a/photo.webp",
])("serves workspace image %s", async (path) => {
  const response = await GET(request(path));
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("private, no-cache");
  expect(getPrivateImage).toHaveBeenCalledWith(
    path,
    expect.objectContaining({ variant: "thumb" })
  );
});

it.each([
  "clubs/club-b/logo/crest.png",
  "clubs/club-b/users/staff-b/profile/photo.webp",
  "clubs/club-a/users/staff-b/profile/photo.webp",
  "users/staff-b/profile/photo.webp",
  "teams/team-b/players/player-b/photo.webp",
  "teams/team-a/players/player-b/photo.webp",
])("returns 404 for an unavailable image at %s", async (path) => {
  const response = await GET(request(path, '"photo"'));
  expect(response.status).toBe(404);
  expect(getPrivateImage).not.toHaveBeenCalled();
});

it("revalidates an authorized image with the supplied ETag", async () => {
  getPrivateImage.mockResolvedValue({ status: 304, etag: '"photo"' });
  const path = "teams/team-a/players/player-a/photo.webp";
  const response = await GET(request(path, '"photo"'));
  expect(response.status).toBe(304);
  expect(getPrivateImage).toHaveBeenCalledWith(path, {
    ifNoneMatch: '"photo"',
    variant: "thumb",
  });
});

it("requires a signed-in viewer", async () => {
  currentUser.mockResolvedValue(null);
  expect((await GET(request("clubs/club-a/logo/crest.png"))).status).toBe(401);
  expect(getPrivateImage).not.toHaveBeenCalled();
});
