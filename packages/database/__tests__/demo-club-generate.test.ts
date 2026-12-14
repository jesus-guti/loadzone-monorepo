import { describe, expect, it } from "vitest";
import {
  generateDemoClub,
  madridInstant,
  summarizeDemoClub,
} from "../scripts/demo-club/generate";

const NOW = new Date("2026-12-14T10:00:00.000Z");
const plan = generateDemoClub({ now: NOW });

describe("generateDemoClub", () => {
  it("is deterministic for the same clock and seed", () => {
    expect(generateDemoClub({ now: NOW })).toEqual(plan);
    expect(generateDemoClub({ now: NOW, seed: 1 })).not.toEqual(plan);
  });

  it("has 20 invented players with no photos and unique names and numbers", () => {
    expect(plan.players).toHaveLength(20);
    expect(new Set(plan.players.map((p) => p.name)).size).toBe(20);
    expect(new Set(plan.players.map((p) => p.shirtNumber)).size).toBe(20);
    expect(plan.players.some((p) => "imageUrl" in p)).toBe(false);
  });

  it("covers about seven weeks up to today and never the future", () => {
    expect(plan.today).toBe("2026-12-14");
    const dates = plan.sessions.map((s) => s.date);
    expect(dates[0] >= "2026-10-26").toBe(true);
    expect(dates.every((date) => date <= plan.today)).toBe(true);
    expect(plan.sessions.every((s) => s.endsAt <= NOW)).toBe(true);
  });

  it("skips a session that has not finished yet today", () => {
    const sundayMorning = new Date("2026-12-13T09:00:00.000Z");
    const early = generateDemoClub({ now: sundayMorning });
    expect(early.sessions.some((s) => s.date === "2026-12-13")).toBe(false);
    const evening = generateDemoClub({
      now: new Date("2026-12-13T20:00:00.000Z"),
    });
    expect(evening.sessions.some((s) => s.date === "2026-12-13")).toBe(true);
  });

  it("names trainings MD+1, MD-4, MD-3, MD-2 around a Sunday match", () => {
    const titles = new Map<number, string>();
    for (const session of plan.sessions) {
      if (session.type === "TRAINING") {
        titles.set(
          new Date(`${session.date}T12:00:00.000Z`).getUTCDay(),
          session.title
        );
      } else {
        expect(new Date(`${session.date}T12:00:00.000Z`).getUTCDay()).toBe(0);
      }
    }
    expect(Object.fromEntries(titles)).toEqual({
      1: "MD+1",
      3: "MD-4",
      4: "MD-3",
      5: "MD-2",
    });
  });

  it("builds a coherent lineup with substitutions and minutes per match", () => {
    const matches = plan.sessions.filter((s) => s.type === "MATCH");
    expect(matches.length).toBeGreaterThanOrEqual(6);
    for (const match of matches) {
      const lineup = match.lineup;
      expect(lineup?.starterIndexes).toHaveLength(11);
      expect(lineup?.benchIndexes.length).toBeGreaterThanOrEqual(6);
      const squad = [
        ...(lineup?.starterIndexes ?? []),
        ...(lineup?.benchIndexes ?? []),
      ];
      expect(new Set(squad).size).toBe(squad.length);
      expect(lineup?.substitutions.length).toBeGreaterThan(0);
      for (const change of lineup?.substitutions ?? []) {
        expect(lineup?.starterIndexes).toContain(change.outIndex);
        expect(lineup?.benchIndexes).toContain(change.inIndex);
        expect(change.minute).toBeGreaterThan(45);
        expect(change.minute).toBeLessThanOrEqual(90);
      }
      for (const row of match.attendance) {
        if (squad.includes(row.playerIndex)) {
          expect(row.minutesPlayed).toBeGreaterThanOrEqual(0);
          expect(row.minutesPlayed).toBeLessThanOrEqual(95);
        }
      }
      const starters = match.attendance.filter((row) =>
        lineup?.starterIndexes.includes(row.playerIndex)
      );
      expect(starters.every((row) => (row.minutesPlayed ?? 0) >= 58)).toBe(
        true
      );
    }
  });

  it("keeps injured players out of lineups and check-ins", () => {
    expect(plan.injuries.length).toBeGreaterThanOrEqual(2);
    expect(plan.injuries.length).toBeLessThanOrEqual(3);
    for (const injury of plan.injuries) {
      const end = injury.endDate ?? plan.today;
      for (const session of plan.sessions) {
        if (session.date < injury.startDate || session.date > end) {
          continue;
        }
        const squad = [
          ...(session.lineup?.starterIndexes ?? []),
          ...(session.lineup?.benchIndexes ?? []),
        ];
        expect(squad).not.toContain(injury.playerIndex);
        expect(
          session.checkIns.some((c) => c.playerIndex === injury.playerIndex)
        ).toBe(false);
        expect(
          session.attendance.find((a) => a.playerIndex === injury.playerIndex)
            ?.status
        ).toBe("EXCUSED");
      }
    }
    const open = plan.injuries.filter((injury) => injury.endDate === null);
    expect(open).toHaveLength(1);
    expect(plan.players[open[0]?.playerIndex ?? -1]?.status).toBe("INJURED");
  });

  it("keeps wellness and RPE inside the form scales", () => {
    let checked = 0;
    for (const { checkIns } of plan.sessions) {
      for (const { pre, post } of checkIns) {
        if (pre) {
          const w = pre.wellness;
          expect(w.recovery).toBeGreaterThanOrEqual(0);
          expect(w.recovery).toBeLessThanOrEqual(10);
          for (const value of [w.energy, w.soreness, w.sleepQuality]) {
            expect(value).toBeGreaterThanOrEqual(1);
            expect(value).toBeLessThanOrEqual(5);
          }
          expect(w.sleepHours % 0.5).toBe(0);
          checked += 1;
        }
        if (post) {
          expect(post.rpe).toBeGreaterThanOrEqual(0);
          expect(post.rpe).toBeLessThanOrEqual(10);
        }
      }
    }
    expect(checked).toBeGreaterThan(300);
  });

  it("summarizes counts that match the plan", () => {
    const summary = summarizeDemoClub(plan);
    expect(summary.players).toBe(20);
    expect(summary.matches).toBe(
      plan.sessions.filter((s) => s.type === "MATCH").length
    );
    expect(summary.dailyEntries).toBeGreaterThan(0);
    expect(summary.formAnswers).toBe(
      summary.preSubmissions * 5 + summary.postSubmissions
    );
  });
});

describe("madridInstant", () => {
  it("handles winter and summer time", () => {
    expect(madridInstant("2026-12-14", 19, 0).toISOString()).toBe(
      "2026-12-14T18:00:00.000Z"
    );
    expect(madridInstant("2026-07-14", 19, 0).toISOString()).toBe(
      "2026-07-14T17:00:00.000Z"
    );
  });
});
