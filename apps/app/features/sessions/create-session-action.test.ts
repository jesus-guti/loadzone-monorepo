import { beforeEach, describe, expect, it, vi } from "vitest";

const stubs = vi.hoisted(() => ({
  getCurrentStaffContext: vi.fn(),
  revalidatePath: vi.fn(),
  findMany: vi.fn(),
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
      findMany: stubs.findMany,
      create: stubs.create,
    },
  },
}));

import { createSession } from "./actions/session-actions";

type CreatedSession = {
  readonly title: string;
  readonly description: string | null;
  readonly type: string;
};

function isCreatedCall(
  value: unknown
): value is { readonly data: CreatedSession } {
  if (typeof value !== "object" || value === null || !("data" in value)) {
    return false;
  }
  const data: unknown = value.data;
  if (typeof data !== "object" || data === null) {
    return false;
  }
  return (
    "title" in data &&
    typeof data.title === "string" &&
    "description" in data &&
    (typeof data.description === "string" || data.description === null) &&
    "type" in data &&
    typeof data.type === "string"
  );
}

function savedSession(): CreatedSession {
  const call: unknown = stubs.create.mock.calls[0]?.[0];
  if (!isCreatedCall(call)) {
    throw new Error("create was not called with a session");
  }
  return call.data;
}

function form(type: string, startsAt: string): FormData {
  const data = new FormData();
  data.set("type", type);
  data.set("startsAt", startsAt);
  return data;
}

describe("createSession", () => {
  beforeEach(() => {
    stubs.getCurrentStaffContext.mockReset();
    stubs.revalidatePath.mockReset();
    stubs.findMany.mockReset();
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
    stubs.findMany.mockResolvedValue([]);
    stubs.create.mockResolvedValue({ id: "ses-new" });
  });

  it("saves a Wednesday training before Sunday as MD-4 with the strength line", async () => {
    stubs.findMany.mockResolvedValue([
      {
        startsAt: new Date("2026-12-19T23:30:00.000Z"),
        status: "SCHEDULED",
        timezone: "Europe/Madrid",
      },
    ]);

    const result = await createSession(
      { success: false },
      form("TRAINING", "2026-12-16T17:30:00.000Z")
    );

    expect(result).toEqual({
      success: true,
      sessionId: "ses-new",
      href: "/sessions",
    });
    expect(savedSession()).toEqual(
      expect.objectContaining({
        title: "MD-4",
        description: "Fuerza (tensión)",
        type: "TRAINING",
      })
    );
  });

  it("keeps Entrenamiento and writes no description when no match is close", async () => {
    const result = await createSession(
      { success: false },
      form("TRAINING", "2026-12-16T17:30:00.000Z")
    );

    expect(result.success).toBe(true);
    expect(savedSession().title).toBe("Entrenamiento");
    expect(savedSession().description).toBeNull();
  });

  it("ignores a cancelled match", async () => {
    stubs.findMany.mockResolvedValue([
      {
        startsAt: new Date("2026-12-19T23:30:00.000Z"),
        status: "CANCELLED",
        timezone: "Europe/Madrid",
      },
    ]);

    const result = await createSession(
      { success: false },
      form("TRAINING", "2026-12-16T17:30:00.000Z")
    );

    expect(result.success).toBe(true);
    expect(savedSession().title).toBe("Entrenamiento");
    expect(savedSession().description).toBeNull();
  });

  it("keeps a match titled Partido", async () => {
    stubs.findMany.mockResolvedValue([
      {
        startsAt: new Date("2026-12-19T23:30:00.000Z"),
        status: "SCHEDULED",
        timezone: "Europe/Madrid",
      },
    ]);

    const result = await createSession(
      { success: false },
      form("MATCH", "2026-12-19T23:30:00.000Z")
    );

    expect(result.success).toBe(true);
    const saved = savedSession();
    expect(saved.title).toBe("Partido");
    expect(saved.description).toBeNull();
    expect(saved.type).toBe("MATCH");
  });

  it("titles a match after the opponent staff typed", async () => {
    stubs.findMany.mockResolvedValue([]);
    const data = form("MATCH", "2026-12-19T16:00:00.000Z");
    data.set("opponent", "  CD Leganés  ");

    const result = await createSession({ success: false }, data);

    expect(result.success).toBe(true);
    expect(savedSession().title).toBe("Partido vs CD Leganés");
  });

  it("ignores an opponent on a training", async () => {
    stubs.findMany.mockResolvedValue([]);
    const data = form("TRAINING", "2026-12-16T16:00:00.000Z");
    data.set("opponent", "CD Leganés");

    await createSession({ success: false }, data);

    expect(savedSession().title).toBe("Entrenamiento");
  });

  it("ends a training after the planned minutes and logs none", async () => {
    const data = form("TRAINING", "2026-12-16T17:30:00.000Z");
    data.set("plannedMinutes", "75");

    await createSession({ success: false }, data);

    const saved = stubs.create.mock.lastCall?.[0].data;
    expect(saved.endsAt.toISOString()).toBe("2026-12-16T18:45:00.000Z");
    expect(saved).not.toHaveProperty("sharedMinutes");
    expect(stubs.revalidatePath).toHaveBeenCalledWith("/sessions", "layout");
  });

  it("keeps a match at its own length", async () => {
    const data = form("MATCH", "2026-12-16T17:30:00.000Z");
    data.set("plannedMinutes", "75");

    await createSession({ success: false }, data);

    const saved = stubs.create.mock.lastCall?.[0].data;
    expect(saved.endsAt.toISOString()).toBe("2026-12-16T19:05:00.000Z");
  });

  it.each(["0", "301", ""])("rejects %j planned minutes", async (planned) => {
    const data = form("TRAINING", "2026-12-16T17:30:00.000Z");
    data.set("plannedMinutes", planned);

    const result = await createSession({ success: false }, data);

    expect(result.success).toBe(false);
    expect(stubs.create).not.toHaveBeenCalled();
  });

  it("stores the tests staff picked once each", async () => {
    const data = form("TRAINING", "2026-12-16T16:00:00.000Z");
    for (const kind of ["CMJ", "BODY_WEIGHT", "CMJ"]) {
      data.append("physicalTests", kind);
    }

    await createSession({ success: false }, data);

    expect(savedSession()).toMatchObject({
      physicalTests: { create: [{ kind: "CMJ" }, { kind: "BODY_WEIGHT" }] },
    });
  });

  it("refuses an unknown test", async () => {
    const data = form("TRAINING", "2026-12-16T16:00:00.000Z");
    data.append("physicalTests", "VERTICAL_JUMP");

    expect((await createSession({ success: false }, data)).success).toBe(false);
    expect(stubs.create).not.toHaveBeenCalled();
  });

  it("does not create a recovery under a new title", async () => {
    const result = await createSession(
      { success: false },
      form("RECOVERY", "2026-12-14T17:30:00.000Z")
    );

    expect(result).toEqual({
      success: false,
      error: "Elige el tipo y la hora.",
    });
    expect(stubs.create).not.toHaveBeenCalled();
  });
});
