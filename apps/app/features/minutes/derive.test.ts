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
};

describe("minutesPlayedByPlayer", () => {
  it("credits a full starter with 95 and leaves the bench at 0", () => {
    const played = minutesPlayedByPlayer(base);
    expect(played.a).toBe(95);
    expect(played.b).toBe(95);
    expect(played.c).toBe(0);
    expect(fullMatchLength()).toBe(95);
  });

  it("stops a sending-off at that minute", () => {
    const played = minutesPlayedByPlayer({
      ...base,
      substitutions: [{ minute: 30, playerOutId: "a", playerInId: null }],
    });
    expect(played.a).toBe(30);
    expect(played.b).toBe(95);
    expect(played.c).toBe(0);
  });

  it("gives a substitute who enters at 60 the remaining 35", () => {
    const played = minutesPlayedByPlayer({
      ...base,
      substitutions: [{ minute: 60, playerOutId: "a", playerInId: "c" }],
    });
    expect(played).toEqual({ a: 60, b: 95, c: 35 });
  });

  it("does not add the tail when a player leaves at minute 90", () => {
    const played = minutesPlayedByPlayer({
      ...base,
      substitutions: [{ minute: 90, playerOutId: "a", playerInId: "c" }],
    });
    expect(played.a).toBe(90);
    expect(played.c).toBe(5);
  });
});

describe("teamDayMinutes", () => {
  it("counts 95 per match and ignores training on a match day", () => {
    expect(
      teamDayMinutes([
        { type: "MATCH", sharedMinutes: null },
        { type: "MATCH", sharedMinutes: null },
        { type: "TRAINING", sharedMinutes: 80 },
      ])
    ).toBe(190);
  });

  it("uses 80 per training when shared minutes are unset", () => {
    expect(
      teamDayMinutes([
        { type: "TRAINING", sharedMinutes: null },
        { type: "RECOVERY", sharedMinutes: 40 },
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
