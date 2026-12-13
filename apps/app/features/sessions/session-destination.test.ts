import { beforeEach, describe, expect, it, vi } from "vitest";

const stubs = vi.hoisted(() => ({
  getCurrentStaffContext: vi.fn(),
  revalidatePath: vi.fn(),
  findFirst: vi.fn(),
  findMany: vi.fn(),
  update: vi.fn(),
  create: vi.fn(),
}));

vi.mock("next/cache", () => ({
  revalidatePath: stubs.revalidatePath,
}));

vi.mock("@/lib/auth-context", () => ({
  getCurrentStaffContext: stubs.getCurrentStaffContext,
}));

vi.mock("@repo/database", () => ({
  database: {
    teamSession: {
      findFirst: stubs.findFirst,
      findMany: stubs.findMany,
      update: stubs.update,
      create: stubs.create,
    },
  },
}));

import { createSession, updateSession } from "./actions/session-actions";

describe("session open routes", () => {
  beforeEach(() => {
    stubs.getCurrentStaffContext.mockReset();
    stubs.revalidatePath.mockReset();
    stubs.findFirst.mockReset();
    stubs.findMany.mockReset();
    stubs.update.mockReset();
    stubs.create.mockReset();
    stubs.getCurrentStaffContext.mockResolvedValue({
      club: { id: "club-1" },
      activeTeam: {
        id: "team-1",
        timezone: "Europe/Madrid",
        preSessionReminderMinutes: 60,
        postSessionReminderMinutes: 30,
      },
      membershipId: "mem-1",
    });
    stubs.create.mockResolvedValue({ id: "created-1" });
    stubs.findMany.mockResolvedValue([]);
    stubs.update.mockResolvedValue({ id: "match-1" });
    stubs.findFirst.mockResolvedValue({
      id: "match-1",
      seriesId: null,
      startsAt: new Date("2026-12-13T17:00:00"),
      endsAt: new Date("2026-12-13T18:35:00"),
    });
  });

  it("returns the lineup route when a match is created", async () => {
    const form = new FormData();
    form.set("type", "MATCH");
    form.set("startsAt", "2026-12-13T18:00:00");

    const result = await createSession({ success: false }, form);

    expect(result).toEqual({
      success: true,
      sessionId: "created-1",
      href: "/sessions/created-1",
    });
  });

  it("returns the calendar when a training is created", async () => {
    const form = new FormData();
    form.set("type", "TRAINING");
    form.set("startsAt", "2026-12-13T18:00:00");

    const result = await createSession({ success: false }, form);

    expect(result.href).toBe("/sessions");
  });

  it("returns the lineup route when a match is edited", async () => {
    const form = new FormData();
    form.set("sessionId", "match-1");
    form.set("title", "Partido");
    form.set("type", "MATCH");
    form.set("visibility", "TEAM_PRIVATE");
    form.set("startsAt", "2026-12-13T18:00:00");
    form.set("endsAt", "2026-12-13T19:35:00");

    const result = await updateSession({ success: false }, form);

    expect(result).toEqual({
      success: true,
      sessionId: "match-1",
      href: "/sessions/match-1",
    });
  });
});
