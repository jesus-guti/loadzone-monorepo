import { beforeEach, describe, expect, it, vi } from "vitest";

const findFirst = vi.fn();

vi.mock("@repo/database", () => ({
  database: { matchLineup: { findFirst } },
}));

const { previousLineup } = await import("./previous-lineup");

describe("previousLineup", () => {
  beforeEach(() => {
    findFirst.mockReset().mockResolvedValue(null);
  });

  it("skips cancelled matches", async () => {
    const startsAt = new Date("2026-11-29T17:00:00Z");

    await previousLineup("team-1", startsAt);

    expect(findFirst.mock.calls[0]?.[0].where.teamSession).toEqual({
      teamId: "team-1",
      type: "MATCH",
      status: { not: "CANCELLED" },
      startsAt: { lt: startsAt },
    });
  });
});
