import { describe, expect, it } from "vitest";
import { generateDemoClub } from "../scripts/demo-club/generate";
import {
  listMediaFiles,
  ownedBlobPathnames,
  planMediaUploads,
  storedImageUrl,
} from "../scripts/demo-club/media";

const PLAYERS = [
  { id: "p1", shirtNumber: 1 },
  { id: "p9", shirtNumber: 9 },
  { id: "p21", shirtNumber: 21 },
];

describe("planMediaUploads", () => {
  it("maps the crest and each photo to the app's upload keys", () => {
    const uploads = planMediaUploads({
      clubId: "club",
      teamId: "team",
      players: PLAYERS,
      files: new Set(["crest.png", "players/1.jpg", "players/9.webp"]),
    });
    expect(uploads).toEqual([
      {
        file: "crest.png",
        pathname: "clubs/club/logo/demo-crest.png",
        contentType: "image/png",
        target: { kind: "crest" },
      },
      {
        file: "players/1.jpg",
        pathname: "teams/team/players/p1/demo-photo.jpg",
        contentType: "image/jpeg",
        target: { kind: "player", playerId: "p1" },
      },
      {
        file: "players/9.webp",
        pathname: "teams/team/players/p9/demo-photo.webp",
        contentType: "image/webp",
        target: { kind: "player", playerId: "p9" },
      },
    ]);
  });

  it("uploads nothing when no images are committed", () => {
    expect(
      planMediaUploads({
        clubId: "club",
        teamId: "team",
        players: PLAYERS,
        files: new Set(),
      })
    ).toEqual([]);
  });
});

describe("storedImageUrl", () => {
  it("stores the private blob route the apps resolve", () => {
    expect(storedImageUrl("teams/t/players/p/demo-photo.jpg")).toBe(
      "/api/blob?pathname=teams%2Ft%2Fplayers%2Fp%2Fdemo-photo.jpg"
    );
  });
});

describe("ownedBlobPathnames", () => {
  it("keeps only private paths under the club and its teams, once each", () => {
    const crest = storedImageUrl("clubs/club/logo/demo-crest.png");
    expect(
      ownedBlobPathnames({
        clubId: "club",
        teamIds: ["team"],
        storedUrls: [
          crest,
          crest,
          storedImageUrl("teams/team/players/p1/demo-photo.jpg"),
          "https://store.private.blob.vercel-storage.com/teams/team/players/p2/x.jpg",
          storedImageUrl("clubs/other-club/logo/x.png"),
          storedImageUrl("teams/other-team/players/p3/x.jpg"),
          "https://example.com/teams/team/players/p4/x.jpg",
          null,
        ],
      })
    ).toEqual([
      "clubs/club/logo/demo-crest.png",
      "teams/team/players/p1/demo-photo.jpg",
      "teams/team/players/p2/x.jpg",
    ]);
  });

  it("matches whole ids, not prefixes of other ids", () => {
    expect(
      ownedBlobPathnames({
        clubId: "club",
        teamIds: ["team"],
        storedUrls: [
          storedImageUrl("clubs/club2/logo/x.png"),
          storedImageUrl("teams/team2/players/p/x.jpg"),
        ],
      })
    ).toEqual([]);
  });
});

describe("committed media", () => {
  it("names every player photo after a roster shirt number", () => {
    const shirts = new Set(
      generateDemoClub({ now: new Date("2026-12-14T12:00:00Z") }).players.map(
        (player) => String(player.shirtNumber)
      )
    );
    const photos = [...listMediaFiles()].filter((file) =>
      file.startsWith("players/")
    );
    for (const photo of photos) {
      const shirt = photo.slice("players/".length).split(".")[0] ?? "";
      expect(shirts.has(shirt), photo).toBe(true);
    }
  });
});
