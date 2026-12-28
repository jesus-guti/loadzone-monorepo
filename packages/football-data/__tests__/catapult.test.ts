import { parseCatapultCsv } from "@repo/football-data/catapult";
import { parse } from "csv-parse/sync";
import { describe, expect, it } from "vitest";
import { catapultCsv } from "./catapult-fixture.js";

const [header, all, game, firstHalf, secondHalf] = catapultCsv.split("\n");

const heartRate = /heart[\s-]+rate|hr load|hr max|red\s+zone/i;

describe("parseCatapultCsv", () => {
  it("reads 36 retained splits from a 100-column, 48-row wrapped export", () => {
    const rows = parseCatapultCsv(catapultCsv);
    expect(header.split(",")).toHaveLength(100);
    expect(catapultCsv.split("\n").slice(1)).toHaveLength(48);
    expect(rows).toHaveLength(36);
    expect(new Set(rows.map(({ playerName }) => playerName)).size).toBe(12);
    expect([...new Set(rows.map(({ split }) => split))]).toEqual([
      "all",
      "1st.half",
      "2nd.half",
    ]);
    expect(rows[0]).toMatchObject({
      date: "2023-03-15",
      sessionTitle: "Fable XI v Quartz XI",
      playerName: "Luma Fable",
      split: "all",
      tags: "game",
      distanceM: 10_123.4,
      playerLoad: 321.46,
      hsrM: 154,
      zone5M: 34,
      accelerationsOver3: 25,
      decelerationsOver3: 29,
      topSpeedKmh: 29.46,
      recordingSeconds: 5432,
      otherMetrics: {
        "Split Start Time": 0.583_333_333,
        "Split End Time": 0.646_203_704,
        "Sprint Distance (m)": 209.25,
        Impacts: 32,
      },
    });
    expect(Object.keys(rows[0].otherMetrics)).toHaveLength(77);
    expect(Object.values(rows[0].otherMetrics)).not.toContain(13);
    expect(JSON.stringify(rows)).not.toMatch(heartRate);
  });

  it("accepts BOM, CRLF and standard CSV with quoted commas and escaped quotes", () => {
    const [, ...wrapped] = parse(catapultCsv, { relax_column_count: true });
    const normal = wrapped.map(([row]) =>
      row.replace(", game,", ',"Friendly, ""Cup""",')
    );
    const rows = parseCatapultCsv([`\uFEFF${header}`, ...normal].join("\r\n"));
    expect(rows).toHaveLength(36);
    expect(rows[0].tags).toBe('Friendly, "Cup"');
  });

  it("omits heart-rate column variants and preserves blank and text extras", () => {
    const [, ...wrapped] = parse(catapultCsv, { relax_column_count: true });
    const withExtras = [
      `${header},Heart-Rate Peak,Time In RED   Zone,Notes,Surface`,
      ...wrapped.map(([row]) => `${row},185,23,,Turf`),
    ].join("\n");
    expect(parseCatapultCsv(withExtras)[0].otherMetrics).toMatchObject({
      Notes: null,
      Surface: "Turf",
    });
    expect(JSON.stringify(parseCatapultCsv(withExtras))).not.toMatch(heartRate);
  });

  it("accepts the three retained splits without game", () => {
    expect(
      parseCatapultCsv([header, all, firstHalf, secondHalf].join("\n"))
    ).toHaveLength(3);
  });

  it.each([
    ["player,date\nLuma Fable,45000", "header is missing or invalid"],
    [`${header},Tags`, "header is missing or invalid"],
    [header, "contains no player rows"],
    [[header, all.slice(0, -1)].join("\n"), "has malformed quoting"],
    [[header, "45000,Fable XI"].join("\n"), "row does not match the header"],
    [[header, all, all].join("\n"), "has a duplicate player split"],
    [[header, all, firstHalf].join("\n"), "is missing a required player split"],
  ])("rejects malformed input %#", (input, message) => {
    expect(() => parseCatapultCsv(input)).toThrow(`Catapult CSV ${message}`);
  });

  it.each([
    ["2nd.half", "unknown", "invalid split"],
    ["Fable XI", "Moss XI", "more than one session"],
    ["45000", "45001", "more than one session"],
    ["45000", "60", "invalid Excel date"],
    ["2716", "2716.5", "invalid number in Duration"],
    ["321.4567", "NaN", "invalid number in Player Load"],
    ["29.4567", "-29.4567", "invalid number in Top Speed"],
  ])("rejects %s changed to %s", (before, after, message) => {
    const input = [
      header,
      all,
      game,
      firstHalf,
      secondHalf.replace(before, after),
    ];
    expect(() => parseCatapultCsv(input.join("\n"))).toThrow(message);
  });
});
