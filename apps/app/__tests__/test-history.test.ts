import { describe, expect, it } from "vitest";
import {
  attachSessions,
  buildSquadEvolution,
  buildTestTimeline,
  latestTestKind,
  type TestResult,
} from "@/features/physical-tests/test-history";

const morning = { id: "s1", title: "MD-4", startsAt: "2026-12-09T10:00" };
const evening = {
  id: "s2",
  title: "Gimnasio",
  startsAt: "2026-12-09T19:00",
};

function result({
  playerId = "ana",
  kind = "CMJ",
  date,
  session = null,
  value = 30,
}: Partial<Omit<TestResult, "attempts">> & { date: string }): TestResult {
  return { playerId, kind, date, value, attempts: [value], session };
}

describe("attaching sessions", () => {
  const sessions = [
    {
      session: morning,
      kinds: ["CMJ"] satisfies TestResult["kind"][],
    },
    {
      session: evening,
      kinds: ["CMJ", "BODY_WEIGHT"] satisfies TestResult["kind"][],
    },
  ];
  const bare = (kind: TestResult["kind"], date: string) => ({
    playerId: "ana",
    kind,
    date,
    value: 30,
    attempts: [30],
  });

  it("takes the first session of the day with the test marked", () => {
    expect(
      attachSessions(
        [
          bare("CMJ", "2026-12-09"),
          bare("BODY_WEIGHT", "2026-12-09"),
          bare("COOPER", "2026-12-09"),
          bare("CMJ", "2026-12-10"),
        ],
        sessions
      ).map((attached) => attached.session?.title ?? null)
    ).toEqual(["MD-4", "Gimnasio", null, null]);
  });
});

describe("test timeline", () => {
  it("has one occasion per day and session, oldest first", () => {
    expect(
      buildTestTimeline([
        result({ date: "2026-12-16" }),
        result({ kind: "COOPER", date: "2026-12-09", session: evening }),
        result({
          kind: "BODY_WEIGHT",
          date: "2026-12-09",
          session: morning,
        }),
        result({ date: "2026-12-09", session: morning }),
        result({ playerId: "bea", date: "2026-12-09", session: morning }),
      ])
    ).toEqual([
      {
        date: "2026-12-09",
        session: morning,
        tests: [
          { kind: "CMJ", players: 2 },
          { kind: "BODY_WEIGHT", players: 1 },
        ],
      },
      {
        date: "2026-12-09",
        session: evening,
        tests: [{ kind: "COOPER", players: 1 }],
      },
      {
        date: "2026-12-16",
        session: null,
        tests: [{ kind: "CMJ", players: 1 }],
      },
    ]);
  });
});

describe("squad evolution", () => {
  const players = [
    { id: "ana", name: "Ana", imageUrl: null },
    { id: "bea", name: "Bea", imageUrl: null },
    { id: "carla", name: "Carla", imageUrl: null },
  ];
  const results = [
    result({ playerId: "bea", date: "2026-12-09", value: 31 }),
    result({ date: "2026-12-16", value: 34 }),
    result({ date: "2026-12-09", value: 33 }),
    result({
      playerId: "carla",
      kind: "BODY_WEIGHT",
      date: "2026-12-23",
      value: 60,
    }),
  ];

  it("keeps the players' order, ascending unique dates and only that test", () => {
    const { dates, rows } = buildSquadEvolution({
      kind: "CMJ",
      players,
      results,
    });

    expect(dates).toEqual(["2026-12-09", "2026-12-16"]);
    expect(
      rows.map((row) => [row.player.name, row.results.map((r) => r.value)])
    ).toEqual([
      ["Ana", [33, 34]],
      ["Bea", [31]],
    ]);
  });
});

describe("latest test kind", () => {
  it("is the kind of the last result, or CMJ without results", () => {
    expect(
      latestTestKind([
        result({ date: "2026-12-09" }),
        result({ kind: "COOPER", date: "2026-12-16" }),
      ])
    ).toBe("COOPER");
    expect(latestTestKind([])).toBe("CMJ");
  });
});
