import { describe, expect, it } from "vitest";
import { resolveLoadMinutes } from "../session-minutes";

const training = {
  sessionType: "TRAINING" as const,
  minutesPlayed: null,
  sharedMinutes: 80,
  checkInDuration: 40,
};

describe("resolveLoadMinutes", () => {
  it("credits a training player the team minutes", () => {
    expect(resolveLoadMinutes(training)).toBe(80);
  });

  it("prefers a player's exception over the team minutes", () => {
    expect(resolveLoadMinutes({ ...training, minutesPlayed: 45 })).toBe(45);
  });

  it("treats an exception of 0 as a real value", () => {
    expect(resolveLoadMinutes({ ...training, minutesPlayed: 0 })).toBe(0);
  });

  it("uses match minutes and never the shared minutes of a match", () => {
    const match = { ...training, sessionType: "MATCH" as const };
    expect(resolveLoadMinutes({ ...match, minutesPlayed: 70 })).toBe(70);
    expect(resolveLoadMinutes(match)).toBe(40);
  });

  it("falls back to check-in duration without logged minutes", () => {
    expect(resolveLoadMinutes({ ...training, sharedMinutes: null })).toBe(40);
  });

  it("uses check-in duration without a session", () => {
    expect(
      resolveLoadMinutes({
        ...training,
        sessionType: null,
        minutesPlayed: 45,
      })
    ).toBe(40);
  });
});
