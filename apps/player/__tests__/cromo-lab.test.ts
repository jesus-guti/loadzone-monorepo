import { CROMO_TIERS, streakCountToCromoTier } from "@repo/streak-cromo/model";
import { describe, expect, it } from "vitest";

import {
  DEMO_STREAK,
  LAB_CROMO_STREAKS,
  parseLabStreak,
} from "../app/[token]/prototype-dd-05/constants";

describe("parseLabStreak", () => {
  it("defaults to DEMO_STREAK and rejects invalid query values", () => {
    expect(parseLabStreak(undefined)).toBe(DEMO_STREAK);
    expect(parseLabStreak("")).toBe(DEMO_STREAK);
    expect(parseLabStreak("nope")).toBe(DEMO_STREAK);
    expect(parseLabStreak("-1")).toBe(DEMO_STREAK);
    expect(parseLabStreak("14")).toBe(14);
  });

  it("lab presets land on all six cromo tiers", () => {
    expect(LAB_CROMO_STREAKS.map(streakCountToCromoTier)).toEqual([
      ...CROMO_TIERS,
    ]);
  });
});
