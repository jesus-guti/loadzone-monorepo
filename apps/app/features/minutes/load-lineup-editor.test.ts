import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@repo/database", () => ({
  database: { player: { findMany: vi.fn(async () => []) } },
}));

vi.mock("@/features/minutes/previous-lineup", () => ({
  previousLineup: vi.fn(async () => null),
}));

import { changeWindow } from "./changes-window";
import { loadLineupEditorState } from "./load-lineup-editor";

// Vercel runs the server in UTC: a match typed as 17:00 is stored as 17:00Z.
const originalTimeZone = process.env.TZ;
beforeAll(() => {
  process.env.TZ = "UTC";
});
afterAll(() => {
  process.env.TZ = originalTimeZone;
});

describe("loadLineupEditorState kickoff", () => {
  it.each([
    ["winter (CET)", "2026-12-13T17:00:00.000Z", "2026-12-13T16:00:00.000Z"],
    ["summer (CEST)", "2026-06-13T17:00:00.000Z", "2026-06-13T15:00:00.000Z"],
  ])("hands the editor a 17:00 Madrid kickoff in %s", async (_season, storedIso, kickoffIso) => {
    const state = await loadLineupEditorState(
      {
        id: "session-1",
        type: "MATCH",
        startsAt: new Date(storedIso),
        sharedMinutes: null,
        teamId: "team-1",
        lineup: null,
      },
      "F_4_4_2",
      "Europe/Madrid"
    );
    const kickoff = new Date(kickoffIso);
    const window = (now: Date) =>
      changeWindow({
        startsAt: new Date(state.startsAt),
        timeZone: state.timeZone,
        now,
      });

    expect(window(new Date(kickoff.getTime() - 60_000))).toEqual({
      status: "closed",
      message: "Los cambios se pueden anotar desde las 17:00",
    });
    expect(window(kickoff).status).toBe("open");
    expect(window(new Date(kickoff.getTime() + 60_000)).status).toBe("open");
  });
});
