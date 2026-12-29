import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createSession,
  moveSession,
  updateSession,
} from "./actions/session-actions";

type Row = {
  id: string;
  title: string;
  startsAt: Date;
  endsAt: Date;
};

const rows = vi.hoisted(() => new Map<string, Row>());

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

vi.mock("@/lib/auth-context", () => ({
  getCurrentStaffContext: async () => ({
    club: { id: "club-1" },
    activeTeam: { id: "team-1", timezone: "Europe/Madrid" },
    membershipId: "membership-1",
  }),
}));

vi.mock("@repo/database", () => ({
  database: {
    teamSession: {
      create: async ({ data }: { data: Omit<Row, "id"> }) => {
        rows.set("created", { ...data, id: "created" });
        return { id: "created" };
      },
      findFirst: async ({ where }: { where: { id: string } }) => {
        const row = rows.get(where.id);
        return row ? { ...row, seriesId: "series-1" } : null;
      },
      findMany: async ({ where }: { where: { startsAt?: { gte: Date } } }) => {
        const from = where.startsAt?.gte ?? new Date(0);
        return [...rows.values()].filter((row) => row.startsAt >= from);
      },
      update: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: Partial<Row>;
      }) => {
        const row = rows.get(where.id);
        if (!row) {
          throw new Error(`No session ${where.id}`);
        }
        rows.set(where.id, { ...row, ...data });
      },
    },
    $transaction: (writes: Promise<unknown>[]) => Promise.all(writes),
  },
}));

function store(id: string, startsAt: string, endsAt: string) {
  rows.set(id, {
    id,
    title: "Partido",
    startsAt: new Date(startsAt),
    endsAt: new Date(endsAt),
  });
}

function stored(id: string) {
  const row = rows.get(id);
  return row && [row.startsAt.toISOString(), row.endsAt.toISOString()];
}

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) {
    data.set(name, value);
  }
  return data;
}

const cases = [
  {
    start: "2026-07-06T18:00",
    end: "2026-07-06T19:00",
    startsAt: "2026-07-06T16:00:00.000Z",
    endsAt: "2026-07-06T17:00:00.000Z",
    matchAt: "2026-07-09T16:00:00.000Z",
  },
  {
    start: "2026-07-06T22:30",
    end: "2026-07-06T23:30",
    startsAt: "2026-07-06T20:30:00.000Z",
    endsAt: "2026-07-06T21:30:00.000Z",
    matchAt: "2026-07-09T16:00:00.000Z",
  },
  {
    start: "2026-12-07T18:00",
    end: "2026-12-07T19:00",
    startsAt: "2026-12-07T17:00:00.000Z",
    endsAt: "2026-12-07T18:00:00.000Z",
    matchAt: "2026-12-10T17:00:00.000Z",
  },
  {
    start: "2026-12-07T22:30",
    end: "2026-12-07T23:30",
    startsAt: "2026-12-07T21:30:00.000Z",
    endsAt: "2026-12-07T22:30:00.000Z",
    matchAt: "2026-12-10T17:00:00.000Z",
  },
  {
    start: "2026-03-29T18:00",
    end: "2026-03-29T19:00",
    startsAt: "2026-03-29T16:00:00.000Z",
    endsAt: "2026-03-29T17:00:00.000Z",
    matchAt: "2026-04-01T16:00:00.000Z",
  },
  {
    start: "2026-03-29T22:30",
    end: "2026-03-29T23:30",
    startsAt: "2026-03-29T20:30:00.000Z",
    endsAt: "2026-03-29T21:30:00.000Z",
    matchAt: "2026-04-01T16:00:00.000Z",
  },
  {
    start: "2026-10-25T18:00",
    end: "2026-10-25T19:00",
    startsAt: "2026-10-25T17:00:00.000Z",
    endsAt: "2026-10-25T18:00:00.000Z",
    matchAt: "2026-10-28T17:00:00.000Z",
  },
  {
    start: "2026-10-25T22:30",
    end: "2026-10-25T23:30",
    startsAt: "2026-10-25T21:30:00.000Z",
    endsAt: "2026-10-25T22:30:00.000Z",
    matchAt: "2026-10-28T17:00:00.000Z",
  },
];

describe.each([
  "UTC",
  "Europe/Madrid",
])("Madrid session times on a %s server", (serverZone) => {
  beforeEach(() => {
    vi.stubEnv("TZ", serverZone);
    rows.clear();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each(cases)("creates $start as $startsAt, titled MD-3", async ({
    start,
    startsAt,
    endsAt,
    matchAt,
  }) => {
    store("match", matchAt, matchAt);

    await createSession(
      { success: false },
      form({ type: "TRAINING", startsAt: start, plannedMinutes: "60" })
    );

    expect(stored("created")).toEqual([startsAt, endsAt]);
    expect(rows.get("created")?.title).toBe("MD-3");
  });

  it.each(cases)("moves a session to $start as $startsAt", async ({
    start,
    startsAt,
    endsAt,
  }) => {
    store("moved", "2026-02-02T10:00:00.000Z", "2026-02-02T11:00:00.000Z");

    await moveSession({ sessionId: "moved", startsAt: start });

    expect(stored("moved")).toEqual([startsAt, endsAt]);
  });

  it.each(cases)("edits a session to $start as $startsAt", async ({
    start,
    end,
    startsAt,
    endsAt,
  }) => {
    store("edited", "2026-02-02T10:00:00.000Z", "2026-02-02T11:00:00.000Z");

    await updateSession(
      { success: false },
      form({
        sessionId: "edited",
        title: "Entrenamiento",
        type: "TRAINING",
        visibility: "TEAM_PRIVATE",
        startsAt: start,
        endsAt: end,
      })
    );

    expect(stored("edited")).toEqual([startsAt, endsAt]);
  });

  it.each([
    {
      edit: "one hour later",
      startsAt: "2026-03-22T19:00",
      endsAt: "2026-03-22T20:00",
      current: ["2026-03-22T18:00:00.000Z", "2026-03-22T19:00:00.000Z"],
      next: ["2026-03-29T17:00:00.000Z", "2026-03-29T18:00:00.000Z"],
    },
    {
      edit: "eight days later",
      startsAt: "2026-03-30T18:00",
      endsAt: "2026-03-30T19:00",
      current: ["2026-03-30T16:00:00.000Z", "2026-03-30T17:00:00.000Z"],
      next: ["2026-04-06T16:00:00.000Z", "2026-04-06T17:00:00.000Z"],
    },
  ])("keeps a series on one clock time across the March change, $edit", async ({
    startsAt,
    endsAt,
    current,
    next,
  }) => {
    store("past", "2026-03-15T17:00:00.000Z", "2026-03-15T18:00:00.000Z");
    store("current", "2026-03-22T17:00:00.000Z", "2026-03-22T18:00:00.000Z");
    store("next", "2026-03-29T16:00:00.000Z", "2026-03-29T17:00:00.000Z");

    await updateSession(
      { success: false },
      form({
        sessionId: "current",
        title: "Entrenamiento",
        type: "TRAINING",
        visibility: "TEAM_PRIVATE",
        startsAt,
        endsAt,
        scope: "futureAndCurrent",
      })
    );

    expect(["past", "current", "next"].map(stored)).toEqual([
      ["2026-03-15T17:00:00.000Z", "2026-03-15T18:00:00.000Z"],
      current,
      next,
    ]);
  });

  it.each([
    "2026-07-06T18:00:00.000Z",
    "2026-07-06T18:00+02:00",
    "2026-02-31T18:00",
    "",
  ])("refuses %j as a start", async (startsAt) => {
    store("kept", "2026-02-02T10:00:00.000Z", "2026-02-02T11:00:00.000Z");

    const results = await Promise.all([
      createSession({ success: false }, form({ type: "TRAINING", startsAt })),
      moveSession({ sessionId: "kept", startsAt }),
      updateSession(
        { success: false },
        form({
          sessionId: "kept",
          title: "Entrenamiento",
          type: "TRAINING",
          visibility: "TEAM_PRIVATE",
          startsAt,
          endsAt: "2026-07-06T23:00",
        })
      ),
    ]);

    expect(results.map((result) => result.success)).toEqual([
      false,
      false,
      false,
    ]);
    expect(stored("created")).toBeUndefined();
    expect(stored("kept")).toEqual([
      "2026-02-02T10:00:00.000Z",
      "2026-02-02T11:00:00.000Z",
    ]);
  });
});
