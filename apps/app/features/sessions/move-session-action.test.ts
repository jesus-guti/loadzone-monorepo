import { beforeEach, describe, expect, it, vi } from "vitest";

const stubs = vi.hoisted(() => ({
  getCurrentStaffContext: vi.fn(),
  revalidatePath: vi.fn(),
  findFirst: vi.fn(),
  update: vi.fn(),
  create: vi.fn(),
}));

vi.mock("next/cache", () => ({
  revalidatePath: stubs.revalidatePath,
}));

vi.mock("next/navigation", () => ({
  redirect: vi.fn(),
}));

vi.mock("@/lib/auth-context", () => ({
  getCurrentStaffContext: stubs.getCurrentStaffContext,
}));

vi.mock("@repo/database", () => ({
  database: {
    teamSession: {
      findFirst: stubs.findFirst,
      update: stubs.update,
      create: stubs.create,
    },
  },
}));

import { moveSession } from "./actions/session-actions";

const MINUTE_MS = 60_000;

type Row = {
  id: string;
  teamId: string;
  startsAt: Date;
  endsAt: Date;
};

type SessionWhere = {
  readonly where: { readonly id: string; readonly teamId: string };
};

type SessionUpdate = {
  readonly where: { readonly id: string };
  readonly data: { readonly startsAt: Date; readonly endsAt: Date };
};

describe("moveSession", () => {
  let rows: Row[];

  beforeEach(() => {
    rows = [
      {
        id: "ses-1",
        teamId: "team-1",
        startsAt: new Date(2026, 11, 10, 18, 30),
        endsAt: new Date(2026, 11, 10, 19, 20),
      },
    ];
    stubs.getCurrentStaffContext.mockReset();
    stubs.revalidatePath.mockReset();
    stubs.create.mockReset();
    stubs.update.mockReset();
    stubs.getCurrentStaffContext.mockResolvedValue({
      club: { id: "club-1" },
      activeTeam: { id: "team-1" },
      membershipId: "mem-1",
    });
    stubs.findFirst.mockImplementation((args: SessionWhere) => {
      return (
        rows.find(
          (row) => row.id === args.where.id && row.teamId === args.where.teamId
        ) ?? null
      );
    });
    stubs.update.mockImplementation((args: SessionUpdate) => {
      const row = rows.find((entry) => entry.id === args.where.id);
      if (!row) {
        throw new Error("missing");
      }
      row.startsAt = args.data.startsAt;
      row.endsAt = args.data.endsAt;
      return row;
    });
  });

  it("updates the same session and does not create another", async () => {
    const before = rows.length;
    const target = new Date(2026, 11, 12, 18, 30);
    const result = await moveSession({
      sessionId: "ses-1",
      startsAt: target.toISOString(),
    });

    expect(result).toEqual({ success: true, sessionId: "ses-1" });
    expect(rows).toHaveLength(before);
    const moved = rows[0];
    if (!moved) {
      throw new Error("expected the original session to remain");
    }
    expect(moved.id).toBe("ses-1");
    expect(moved.startsAt).toEqual(target);
    expect(moved.endsAt.getTime() - moved.startsAt.getTime()).toBe(
      50 * MINUTE_MS
    );
    expect(stubs.create).not.toHaveBeenCalled();
    expect(stubs.revalidatePath).toHaveBeenCalledWith("/sessions");
    expect(stubs.revalidatePath).toHaveBeenCalledWith("/sessions/ses-1");
  });

  it("does not create a session when the source is missing", async () => {
    const before = rows.length;
    const result = await moveSession({
      sessionId: "missing",
      startsAt: new Date(2026, 11, 12, 18, 30).toISOString(),
    });

    expect(result.success).toBe(false);
    expect(rows).toHaveLength(before);
    expect(stubs.create).not.toHaveBeenCalled();
    expect(stubs.update).not.toHaveBeenCalled();
  });
});
