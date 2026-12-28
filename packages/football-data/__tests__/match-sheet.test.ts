import { describe, expect, it } from "vitest";
import corrected from "../examples/match-sheet.corrected.json" with {
  type: "json",
};
import incomplete from "../examples/match-sheet.incomplete.json" with {
  type: "json",
};
import valid from "../examples/match-sheet.valid.json" with { type: "json" };
import { parseMatchSheet } from "../index.js";

const sheet = {
  source: "fictional-match-feed",
  id: "match-fictional-900",
  revision: 1,
  startsAt: "2030-03-09T18:00:00Z",
  starters: ["p1", "p2"],
  substitutes: ["p3"],
  participation: null,
};
const record = {
  source: "fictional-match-feed",
  id: "match-fictional-900",
  revision: 1,
};
const rejected = (field: string, problem: string) => ({
  ok: false,
  record,
  errors: [{ field, problem }],
});

const at = { minute: 60, stoppage: null };
const events = (substitutions: unknown[], dismissals: unknown[]) => ({
  participation: { kind: "complete_events", substitutions, dismissals },
});
const minutes = (...playerIds: string[]) => ({
  participation: {
    kind: "aggregated_minutes",
    players: playerIds.map((playerId) => ({ playerId, minutesPlayed: 0 })),
  },
});
const substitution = (playerOffId: string, playerOnId: string) => ({
  playerOffId,
  playerOnId,
  ...at,
});
const dismissal = (playerId: string) => ({ playerId, ...at });

describe("parseMatchSheet", () => {
  it.each([
    valid,
    incomplete,
    corrected,
  ])("accepts example $id revision $revision unchanged", (example) => {
    expect(parseMatchSheet(example)).toEqual({ ok: true, data: example });
  });

  it("keeps the match identity and raises the revision on correction", () => {
    expect(parseMatchSheet(incomplete)).toMatchObject({
      data: {
        source: "fictional-match-feed",
        id: "match-fictional-002",
        revision: 1,
      },
    });
    expect(parseMatchSheet(corrected)).toMatchObject({
      data: {
        source: "fictional-match-feed",
        id: "match-fictional-002",
        revision: 2,
      },
    });
  });

  it("tells no substitutions, aggregated minutes, and silence apart", () => {
    expect(parseMatchSheet({ ...sheet, ...events([], []) })).toMatchObject({
      ok: true,
      data: {
        participation: {
          kind: "complete_events",
          substitutions: [],
          dismissals: [],
        },
      },
    });
    expect(parseMatchSheet({ ...sheet, ...minutes("p1") })).toMatchObject({
      ok: true,
      data: {
        participation: {
          kind: "aggregated_minutes",
          players: [{ playerId: "p1", minutesPlayed: 0 }],
        },
      },
    });
    expect(parseMatchSheet(sheet)).toMatchObject({
      ok: true,
      data: { participation: null },
    });
  });

  it.each([
    [{ starters: ["p1", "p1"] }, "starters[1]", "duplicate"],
    [{ substitutes: ["p1"] }, "substitutes[0]", "duplicate"],
    [minutes("p1", "p1"), "participation.players[1].playerId", "duplicate"],
    [
      events([], [dismissal("p1"), dismissal("p1")]),
      "participation.dismissals[1].playerId",
      "duplicate",
    ],
    [
      events([substitution("p1", "p1")], []),
      "participation.substitutions[0].playerOnId",
      "duplicate",
    ],
    [
      events([substitution("p9", "p3")], []),
      "participation.substitutions[0].playerOffId",
      "not_on_sheet",
    ],
    [
      events([substitution("p1", "p9")], []),
      "participation.substitutions[0].playerOnId",
      "not_on_sheet",
    ],
    [
      events([], [dismissal("p9")]),
      "participation.dismissals[0].playerId",
      "not_on_sheet",
    ],
    [minutes("p9"), "participation.players[0].playerId", "not_on_sheet"],
  ])("rejects %j at %s as %s", (change, field, problem) => {
    expect(parseMatchSheet({ ...sheet, ...change })).toEqual(
      rejected(field, problem)
    );
  });

  it.each([
    [{ participation: undefined }, "participation", "missing"],
    [{ participation: {} }, "participation.kind", "missing"],
    [{ participation: { kind: "guess" } }, "participation.kind", "invalid"],
    [{ starters: [] }, "starters", "invalid"],
  ])("rejects %j at %s as %s", (change, field, problem) => {
    expect(parseMatchSheet({ ...sheet, ...change })).toEqual(
      rejected(field, problem)
    );
  });

  it("keeps the valid id when the revision is invalid", () => {
    expect(parseMatchSheet({ ...sheet, revision: -1 })).toEqual({
      ok: false,
      record: {
        source: "fictional-match-feed",
        id: "match-fictional-900",
        revision: null,
      },
      errors: [{ field: "revision", problem: "invalid" }],
    });
  });

  it("does not repeat a person's name sent as the record id", () => {
    expect(parseMatchSheet({ ...sheet, id: "Jane Fictional" })).toEqual({
      ok: false,
      record: { source: "fictional-match-feed", id: null, revision: 1 },
      errors: [{ field: "id", problem: "invalid" }],
    });
  });

  it.each([
    ["heartRate", 187],
    ["positions", [[41.387, 2.17]]],
    ["notes", "limped off"],
    ["playerName", "Jane Fictional"],
  ])("rejects the extra key %s without echoing it", (key, value) => {
    expect(parseMatchSheet({ ...sheet, [key]: value })).toEqual(
      rejected("", "unrecognized_key")
    );
  });

  it("requires an offset on startsAt and preserves it", () => {
    expect(
      parseMatchSheet({ ...sheet, startsAt: "2030-03-09T18:00:00" })
    ).toEqual(rejected("startsAt", "invalid"));
    expect(
      parseMatchSheet({ ...sheet, startsAt: "2030-03-09T18:00:00-03:30" })
    ).toMatchObject({ data: { startsAt: "2030-03-09T18:00:00-03:30" } });
  });

  it.each([
    [undefined, "missing"],
    ["Jane Fictional", "invalid"],
  ])("reports %j as a %s record with no identity", (input, problem) => {
    expect(parseMatchSheet(input)).toEqual({
      ok: false,
      record: { source: null, id: null, revision: null },
      errors: [{ field: "", problem }],
    });
  });
});
