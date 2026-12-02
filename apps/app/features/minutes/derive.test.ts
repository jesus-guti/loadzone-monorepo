import { resolveLoadMinutes } from "@repo/database/session-minutes";
import { describe, expect, it } from "vitest";
import {
  FORMATION_LABEL,
  FORMATIONS,
  fullMatchLength,
  matchLineupStart,
  minutesPlayedByPlayer,
  shouldPromptMinutes,
  teamDayMinutes,
} from "./derive";

const base = {
  starterIds: ["a", "b"],
  benchIds: ["c"],
  substitutions: [] as {
    minute: number;
    playerOutId: string;
    playerInId: string | null;
  }[],
  stoppageFirst: 2,
  stoppageSecond: 4,
  extraTime: false,
  stoppageExtraFirst: 1,
  stoppageExtraSecond: 1,
};

describe("minutesPlayedByPlayer", () => {
  it("credits starters with open play plus stoppage and leaves the bench at 0", () => {
    const played = minutesPlayedByPlayer(base);
    expect(played.a).toBe(90 + 2 + 4);
    expect(played.c).toBe(0);
    expect(fullMatchLength(base)).toBe(96);
  });

  it("stops a sending-off and does not give those minutes to anyone else", () => {
    const played = minutesPlayedByPlayer({
      ...base,
      substitutions: [{ minute: 70, playerOutId: "a", playerInId: null }],
    });
    expect(played.a).toBe(70 + 2);
    expect(played.b).toBe(96);
    expect(played.c).toBe(0);
  });

  it("gives the substitute the rest of the match including second-half stoppage only", () => {
    const played = minutesPlayedByPlayer({
      ...base,
      substitutions: [{ minute: 60, playerOutId: "a", playerInId: "c" }],
    });
    expect(played.a).toBe(60 + 2);
    expect(played.c).toBe(30 + 4);
  });

  it("does not add penalty-shoot-out time and does add two extra-time halves", () => {
    const withExtra = minutesPlayedByPlayer({
      ...base,
      extraTime: true,
    });
    expect(withExtra.a).toBe(120 + 2 + 4 + 1 + 1);
    expect(fullMatchLength({ ...base, extraTime: true })).toBe(128);
  });
});

describe("a lineup with no stoppage marked", () => {
  const unmarked = {
    ...base,
    stoppageFirst: 0,
    stoppageSecond: 0,
    stoppageExtraFirst: 0,
    stoppageExtraSecond: 0,
  };

  it("counts 95 for whoever finishes the match", () => {
    const played = minutesPlayedByPlayer({
      ...unmarked,
      substitutions: [{ minute: 60, playerOutId: "a", playerInId: "c" }],
    });
    expect(played).toEqual({ a: 60, b: 95, c: 35 });
    expect(fullMatchLength(unmarked)).toBe(95);
  });

  it("keeps the marked figures once either half has stoppage", () => {
    expect(fullMatchLength({ ...unmarked, stoppageFirst: 2 })).toBe(92);
    expect(fullMatchLength({ ...unmarked, stoppageSecond: 3 })).toBe(93);
  });
});

describe("teamDayMinutes", () => {
  it("sums both full match lengths and ignores training on a match day", () => {
    expect(
      teamDayMinutes([
        { type: "MATCH", sharedMinutes: null, fullMatchLength: 96 },
        { type: "MATCH", sharedMinutes: null, fullMatchLength: 90 },
        { type: "TRAINING", sharedMinutes: 80, fullMatchLength: null },
      ])
    ).toBe(186);
  });

  it("uses 80 per training when shared minutes are unset", () => {
    expect(
      teamDayMinutes([
        { type: "TRAINING", sharedMinutes: null, fullMatchLength: null },
        { type: "RECOVERY", sharedMinutes: 40, fullMatchLength: null },
      ])
    ).toBe(120);
  });
});

describe("shouldPromptMinutes", () => {
  it("stays hidden before the configured hour and when everything is logged", () => {
    const sessions = [
      {
        cancelled: false,
        type: "TRAINING" as const,
        sharedMinutes: null,
        hasLineup: false,
      },
    ];
    expect(shouldPromptMinutes({ hour: 19, promptHour: 20, sessions })).toBe(
      false
    );
    expect(
      shouldPromptMinutes({
        hour: 20,
        promptHour: 20,
        sessions: [{ ...sessions[0], sharedMinutes: 80 }],
      })
    ).toBe(false);
    expect(shouldPromptMinutes({ hour: 21, promptHour: 20, sessions })).toBe(
      true
    );
  });
});

describe("resolveLoadMinutes", () => {
  it("prefers match minutes, then shared minutes, then check-in duration", () => {
    expect(
      resolveLoadMinutes({
        sessionType: "MATCH",
        minutesPlayed: 70,
        sharedMinutes: null,
        checkInDuration: 40,
      })
    ).toBe(70);
    expect(
      resolveLoadMinutes({
        sessionType: "TRAINING",
        minutesPlayed: null,
        sharedMinutes: 80,
        checkInDuration: 40,
      })
    ).toBe(80);
    expect(
      resolveLoadMinutes({
        sessionType: null,
        minutesPlayed: null,
        sharedMinutes: null,
        checkInDuration: 40,
      })
    ).toBe(40);
  });
});

describe("formation catalogue", () => {
  it("offers exactly the seven systems", () => {
    expect(FORMATIONS.map((formation) => FORMATION_LABEL[formation])).toEqual([
      "4-4-2",
      "4-3-3",
      "4-2-3-1",
      "3-5-2",
      "5-3-2",
      "5-4-1",
      "3-4-3",
    ]);
  });
});

describe("matchLineupStart", () => {
  const previous = {
    formation: "F_3_5_2" as const,
    players: [
      { playerId: "c", role: "BENCH" as const, sortOrder: 0 },
      { playerId: "b", role: "STARTER" as const, sortOrder: 1 },
      { playerId: "a", role: "STARTER" as const, sortOrder: 0 },
    ],
  };

  const activePlayerIds = new Set(["a", "b", "c", "z"]);

  it("takes the system from the team and the players from the previous match", () => {
    expect(
      matchLineupStart({
        saved: null,
        previous,
        teamDefault: "F_5_4_1",
        activePlayerIds,
      })
    ).toEqual({
      formation: "F_5_4_1",
      starterIds: ["a", "b"],
      benchIds: ["c"],
    });
  });

  it("keeps a saved match's own system and players", () => {
    const saved = {
      formation: "F_3_4_3" as const,
      players: [{ playerId: "z", role: "STARTER" as const, sortOrder: 0 }],
    };
    expect(
      matchLineupStart({
        saved,
        previous,
        teamDefault: "F_5_4_1",
        activePlayerIds,
      })
    ).toEqual({ formation: "F_3_4_3", starterIds: ["z"], benchIds: [] });
  });

  it("starts empty on the team system when there is no earlier lineup", () => {
    expect(
      matchLineupStart({
        saved: null,
        previous: null,
        teamDefault: "F_4_4_2",
        activePlayerIds,
      })
    ).toEqual({ formation: "F_4_4_2", starterIds: [], benchIds: [] });
  });

  it("does not copy a player who is no longer on the active roster", () => {
    expect(
      matchLineupStart({
        saved: null,
        previous,
        teamDefault: "F_4_4_2",
        activePlayerIds: new Set(["b"]),
      })
    ).toEqual({ formation: "F_4_4_2", starterIds: ["b"], benchIds: [] });
  });
});
